import { DOMParser } from "@xmldom/xmldom";
import type JSZip from "jszip";
import type { Doc, Finding } from "./review";
export type Inspection = NonNullable<Doc["inspection"]>;
export const emptyInspection = (): Inspection => ({
  metadata: {},
  comments: 0,
  trackedChanges: 0,
  links: [],
  limitations: [],
});
export function xmlDocument(xml: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml))
    throw Error("XML entities are not supported.");
  let invalid = false;
  const doc = new DOMParser({
    errorHandler: {
      warning: () => {},
      error: () => {
        invalid = true;
      },
      fatalError: () => {
        invalid = true;
      },
    },
  }).parseFromString(xml, "application/xml");
  if (invalid || !doc.documentElement) throw Error("Invalid document XML.");
  return doc;
}
export async function inspectDocx(zip: JSZip): Promise<Inspection> {
  const out = emptyInspection();
  for (const path of [
    "docProps/core.xml",
    "docProps/app.xml",
    "docProps/custom.xml",
  ]) {
    const entry = zip.file(path);
    if (!entry) continue;
    const root = xmlDocument(await entry.async("string"));
    for (const tag of [
      "creator",
      "lastModifiedBy",
      "title",
      "subject",
      "keywords",
      "Template",
      "Company",
      "Manager",
    ]) {
      const nodes = root.getElementsByTagNameNS("*", tag);
      const value = Array.from(nodes)
        .map((n) => n.textContent || "")
        .join("; ")
        .trim();
      if (value) out.metadata[tag] = value.slice(0, 300);
    }
    if (
      path.endsWith("custom.xml") &&
      root.getElementsByTagNameNS("*", "property").length
    )
      out.metadata.customProperties = "Present";
  }
  for (const entry of Object.values(zip.files)) {
    if (/^word\/.*\.xml$/.test(entry.name) && !entry.dir) {
      const root = xmlDocument(await entry.async("string"));
      const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
      if (/^word\/comments\d*\.xml$/.test(entry.name))
        out.comments += root.getElementsByTagNameNS(ns, "comment").length;
      if (!/comments/.test(entry.name))
        for (const tag of ["ins", "del", "moveFrom", "moveTo"])
          out.trackedChanges += root.getElementsByTagNameNS(ns, tag).length;
    }
    if (/^word\/.*\.rels$/.test(entry.name) && !entry.dir) {
      const root = xmlDocument(await entry.async("string"));
      for (const node of Array.from(
        root.getElementsByTagNameNS("*", "Relationship"),
      )) {
        if (
          node.getAttribute("TargetMode") === "External" &&
          /\/hyperlink$/.test(node.getAttribute("Type") || "")
        ) {
          if (out.links.length < 500)
            out.links.push({ url: node.getAttribute("Target") || "" });
          else if (
            !out.limitations.includes(
              "Only the first 500 hyperlink relationships were inspected.",
            )
          )
            out.limitations.push(
              "Only the first 500 hyperlink relationships were inspected.",
            );
        }
      }
    }
  }
  return out;
}
export function hygiene(doc: Doc): Omit<Finding, "id">[] {
  const out: Omit<Finding, "id">[] = [];
  const add = (
    code: string,
    title: string,
    detail: string,
    extra: Partial<Finding> = {},
  ) =>
    out.push({
      docId: doc.id,
      code,
      title,
      detail,
      severity: "review",
      ...extra,
    });
  if (
    /\b(?:final[ _-]?(?:v\d+|final)|v\d{1,3}|copy)\b|\(\d+\)|\b(?:draft|untitled)\b/i.test(
      doc.name.replace(/_/g, " "),
    )
  )
    add(
      "filename",
      "Filename may be a working copy",
      `“${doc.name}” includes a version, duplicate or draft marker. Confirm the intended file; bundle export can create a cleanly named copy.`,
    );
  const inspection = doc.inspection;
  if (inspection?.limitations.length)
    add(
      "inspection-incomplete",
      "Some document inspection was incomplete",
      inspection.limitations.join(" "),
    );
  if (inspection?.comments)
    add(
      "comments",
      "Word comments remain",
      `${inspection.comments} comment(s) are embedded in this DOCX. Open Word’s review pane and resolve/remove them before submitting.`,
      { severity: "attention" },
    );
  if (inspection?.trackedChanges)
    add(
      "tracked-changes",
      "Tracked changes remain",
      `${inspection.trackedChanges} revision element(s) remain in this DOCX. Review and accept or reject them in Word; metadata cleanup does not alter revisions.`,
      { severity: "attention" },
    );
  if (inspection && Object.keys(inspection.metadata).length)
    add(
      "metadata",
      "Review embedded document properties",
      Object.entries(inspection.metadata)
        .map(([k, v]) => `${k}: ${v}`)
        .join(" · ") +
        ". These may be intentional; inspect them before sharing.",
    );
  const seen = new Set<string>();
  const links = [...(inspection?.links || [])];
  let linkLimit = false;
  doc.pages.forEach((page, i) => {
    for (const m of page.matchAll(/(?:https?:\/\/|www\.)[^\s<>"\]]+/gi)) {
      if (links.length >= 500) {
        linkLimit = true;
        break;
      }
      links.push({
        url: m[0].replace(/[).,;]+$/, ""),
        page: i + 1,
        label: m[0],
      });
    }
  });
  if (linkLimit)
    add(
      "link-scan-limit",
      "Link inspection reached its limit",
      "Only the first 500 extracted or annotated URL targets were inspected. Additional targets need manual review.",
    );
  for (const link of links) {
    if (seen.has(link.url)) continue;
    seen.add(link.url);
    const placeholder =
      /your[-_ ]?(?:handle|name|username|profile)|example\.(?:com|org)|localhost|\[(?:insert|your)/i.test(
        link.url,
      );
    let invalid = false;
    try {
      const parsed = new URL(
        link.url.startsWith("www.") ? `https://${link.url}` : link.url,
      );
      invalid = !/^(?:https?:|mailto:|tel:)$/.test(parsed.protocol);
    } catch {
      invalid = true;
    }
    if (placeholder || invalid)
      add(
        "link-hygiene",
        placeholder
          ? "A link looks like a placeholder"
          : "A link target needs review",
        `Target: ${link.url}. ${placeholder ? "Replace this template/example destination." : "The target is malformed or uses an unsupported scheme."} Link destinations are inspected locally; online availability is not tested.`,
        {
          page: link.page,
          quote: link.label,
          severity: placeholder ? "attention" : "review",
        },
      );
  }
  if (doc.name.toLowerCase().endsWith(".pdf") && inspection) {
    const linked = new Set(
      inspection.links.map((l) => l.url.replace(/^https?:\/\//, "")),
    );
    let warned = false;
    doc.pages.forEach((page, i) => {
      const m = page.match(/https?:\/\/[^\s<>"\]]+/i);
      if (
        !warned &&
        m &&
        ![...linked].some((url) =>
          m[0].replace(/^https?:\/\//, "").startsWith(url),
        )
      ) {
        warned = true;
        add(
          "unclickable-link",
          "A printed URL may not be clickable",
          "This extracted URL has no matching PDF link annotation. Check the original layout. Its destination has not been contacted.",
          { page: i + 1, quote: m[0] },
        );
      }
    });
  }
  return out;
}
