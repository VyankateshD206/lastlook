import type { Doc, Expectations, Finding } from "./review.ts";
import { contactCandidates } from "./applicant.ts";
import { recipientChecks } from "./recipient.ts";
type Evidence = { docId: string; page: number; quote: string };
type Fact = Evidence & {
  value: string;
  scale?: number;
  month?: number;
  label?: string;
};
type Draft = Omit<Finding, "id">;
const excerpt = (page: string, index: number, length: number) =>
  page.slice(Math.max(0, index - 45), index + length + 65);
const months = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
function facts(
  doc: Doc,
  kind: "gpa" | "graduation" | "email" | "phone" | "roll",
): Fact[] {
  if (kind === "email" || kind === "phone")
    return contactCandidates(doc, kind).map((f) => ({ ...f, docId: doc.id }));
  const out: Fact[] = [];
  let limited = false;
  doc.pages.forEach((page, i) => {
    if (limited) return;
    const patterns: Record<"gpa" | "graduation" | "roll", RegExp> = {
      roll: /\b(?:roll\s*(?:number|no\.?)|student\s*(?:id|number)|enrol(?:l)?ment\s*(?:id|number|no\.?))\s*[:#=\-]?\s*([A-Z0-9][A-Z0-9\/-]{2,30})\b/gi,
      gpa: /\b(?:(?:cumulative|overall)\s+)?(?:CGPA|GPA|CPI|(?:cumulative\s+)?grade\s+point\s+average)\s*[:=\-]?\s*(\d{1,2}(?:\.\d{1,3})?)(?:\s*(?:\/|out of)\s*(\d{1,2}(?:\.\d+)?))?\b|\b(\d{1,2}\.\d{1,3})\s*(?:\/\s*(\d{1,2}(?:\.\d+)?))?\s*(?:CGPA|GPA|CPI|(?:cumulative\s+)?grade\s+point\s+average)\b/gi,
      graduation:
        /\b(?:expected\s+)?(?:graduation(?:\s+date)?|graduating|graduated|degree\s+(?:conferred|awarded)|completion\s+date)\s*[:\-]?\s*(?:in\s+)?((?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+)?20\d{2})\b/gi,
    };
    for (const m of page.matchAll(patterns[kind])) {
      if (out.length >= 32) {
        limited = true;
        break;
      }
      const index = m.index!;
      const before = page.slice(Math.max(0, index - 45), index);
      if (
        kind === "gpa" &&
        /(?:semester|term|major)\s*[:\-]?\s*$/i.test(before)
      )
        continue;
      let value = m[0].toLowerCase(),
        scale: number | undefined,
        month: number | undefined;
      if (kind === "gpa") {
        value = String(Number(m[1] || m[3]));
        scale = m[2] || m[4] ? Number(m[2] || m[4]) : undefined;
        if (+value > 10 || (scale && (+value > scale || scale > 10))) continue;
      } else if (kind === "graduation") {
        value = m[1].match(/20\d{2}/)![0];
        const monthIndex = months.indexOf(m[1].slice(0, 3).toLowerCase());
        month = monthIndex >= 0 ? monthIndex + 1 : undefined;
      } else if (kind === "roll") {
        if (!/\d/.test(m[1])) continue;
        value = m[1].toUpperCase();
      }
      out.push({
        docId: doc.id,
        page: i + 1,
        quote: excerpt(page, index, m[0].length),
        value,
        scale,
        month,
        label: m[0],
      });
    }
  });
  const unique = new Map(
    out.map((f) => [`${f.value}:${f.scale || ""}:${f.month || ""}`, f]),
  );
  if (limited)
    unique.set("limit", {
      docId: doc.id,
      page: 1,
      quote: "",
      value: "__limit__",
    });
  return [...unique.values()];
}
export function consistency(docs: Doc[], expected: Expectations) {
  const findings: Draft[] = [],
    passed: string[] = [],
    coverage: string[] = [];
  const readable = docs.filter(
    (d) => !d.error && d.pages.some((p) => p.trim()),
  );
  const resumes = readable.filter((d) => d.role === "resume");
  const compared = new Set<string>();
  const addPair = (
    code: string,
    title: string,
    detail: string,
    a: Fact,
    b: Fact,
  ) =>
    findings.push({
      code,
      severity: "review",
      title,
      detail,
      docId: a.docId,
      page: a.page,
      quote: a.quote,
      related: [b],
    });
  for (const resume of resumes) {
    for (const other of readable.filter(
      (d) =>
        d.id !== resume.id &&
        (d.role === "transcript" ||
          d.role === "cover-letter" ||
          d.role === "resume"),
    )) {
      const pair = [resume.id, other.id].sort().join("\0");
      if (compared.has(pair)) continue;
      compared.add(pair);
      const kinds =
        other.role === "transcript"
          ? (["gpa", "graduation"] as const)
          : other.role === "resume"
            ? (["gpa", "graduation", "email", "phone"] as const)
            : (["email", "phone"] as const);
      for (const kind of kinds) {
        const aa = facts(resume, kind),
          bb = facts(other, kind);
        const label =
          kind === "gpa"
            ? "GPA"
            : kind === "graduation"
              ? "Graduation date"
              : kind === "email"
                ? "Contact email"
                : "Phone number";
        if (aa.length !== 1 || bb.length !== 1) {
          coverage.push(
            `${label}: ${resume.name} ↔ ${other.name}: requires one unambiguous value in each file; grades/dates need labels and unlabeled contacts must be in the applicant header.`,
          );
          continue;
        }
        const a = aa[0],
          b = bb[0];
        if (
          kind === "gpa" &&
          ((a.scale && b.scale && a.scale !== b.scale) ||
            (!!a.scale !== !!b.scale && (a.scale || b.scale) !== 4) ||
            ((!a.scale || !b.scale) && +a.value <= 4 !== +b.value <= 4))
        ) {
          coverage.push(
            `GPA: ${resume.name} ↔ ${other.name}: scales differ or cannot be reconciled; no conversion is inferred.`,
          );
          continue;
        }
        const localPhone =
          kind === "phone" &&
          a.value !== b.value &&
          ((a.value.length === 10 && b.value.endsWith(a.value)) ||
            (b.value.length === 10 && a.value.endsWith(b.value)));
        const differs =
          (!localPhone && a.value !== b.value) ||
          (kind === "graduation" &&
            !!a.month &&
            !!b.month &&
            a.month !== b.month);
        if (differs)
          addPair(
            `cross-${kind}`,
            `${label} differs across documents`,
            `${resume.name}: “${a.label}”; ${other.name}: “${b.label}”. Compare the source excerpts. Different programs, reporting periods or intentional contact alternatives may explain this.`,
            a,
            b,
          );
        else
          passed.push(
            `${label} agrees: ${resume.name} and ${other.name}${localPhone ? " (local digits only; country code not verified)" : kind === "graduation" && (!a.month || !b.month) ? " (year only)" : kind === "gpa" && (!a.scale || !b.scale) ? " (recorded value only; scale not fully stated)" : ""}.`,
          );
      }
    }
  }
  if (
    !resumes.length ||
    (resumes.length < 2 && !readable.some((d) => d.role === "transcript"))
  )
    coverage.push(
      "GPA and graduation comparisons require two readable résumés, or a résumé and transcript, with explicit labels. Unlabeled dates and multiple candidate values are not compared.",
    );
  // Explicit student identifiers can occur in any pair of document types.
  for (let i = 0; i < readable.length; i++)
    for (let j = i + 1; j < readable.length; j++) {
      const a = facts(readable[i], "roll"),
        b = facts(readable[j], "roll");
      if (!a.length || !b.length) continue;
      if (a.length !== 1 || b.length !== 1) {
        coverage.push(
          `Roll / student number: ${readable[i].name} ↔ ${readable[j].name}: multiple labeled identifiers need manual review.`,
        );
        continue;
      }
      if (a[0].value !== b[0].value)
        addPair(
          "cross-roll",
          "Roll / student number differs across documents",
          `The labeled student identifiers differ: “${a[0].label}” and “${b[0].label}”. Different institutions or programs may use different identifiers; compare the source excerpts.`,
          a[0],
          b[0],
        );
      else
        passed.push(
          `Roll / student number agrees: ${readable[i].name} and ${readable[j].name} (labeled value only).`,
        );
    }
  for (const doc of readable) {
    if (expected.organization.trim())
      findings.push(
        ...recipientChecks(
          doc,
          expected.organization,
          doc.role === "cover-letter",
        ),
      );
    if (doc.role !== "other") continue;
    const definitions = new Set<string>();
    const referencePattern =
      /\b(Figure|Fig\.|Appendix)\s+([1-9]\d{0,2}|[A-Z])\b/gi;
    doc.pages.forEach((page) => {
      for (const line of page.split(/\n/)) {
        const m = line.match(
          /^\s*(Figure|Fig\.|Appendix)\s+([1-9]\d{0,2}|[A-Z])(?:\s*[:.\-–—]|\s*$|\s+[A-Z])/i,
        );
        if (m)
          definitions.add(
            `${m[1].toLowerCase().startsWith("fig") ? "figure" : "appendix"}:${m[2].toLowerCase()}`,
          );
      }
    });
    const seen = new Set<string>();
    doc.pages.forEach((page, i) => {
      for (const m of page.matchAll(referencePattern)) {
        const key = `${m[1].toLowerCase().startsWith("fig") ? "figure" : "appendix"}:${m[2].toLowerCase()}`;
        const before = page.slice(Math.max(0, m.index! - 50), m.index!);
        if (
          !/\b(?:in|see|refer to|shown in|as in|shown by|from)\s*$/i.test(
            before,
          ) ||
          definitions.has(key) ||
          seen.has(key)
        )
          continue;
        seen.add(key);
        findings.push({
          docId: doc.id,
          page: i + 1,
          quote: excerpt(page, m.index!, m[0].length),
          code: "dangling-reference",
          severity: "review",
          title: `No extracted caption found for ${m[0]}`,
          detail:
            "This reference has no matching line-start caption or appendix heading in this file’s extracted text. Image-only captions, unusual layouts or a separate attachment may explain it. Inspect the original; this is not proof the figure is missing.",
        });
      }
    });
  }
  return { findings, passed, coverage };
}
