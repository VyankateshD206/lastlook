import { contactCandidates } from "./applicant.ts";
export type Role = "resume" | "cover-letter" | "transcript" | "other";
export const roles: Record<Role, string> = {
  resume: "Résumé / CV",
  "cover-letter": "Cover letter",
  transcript: "Transcript",
  other: "Other document",
};
export type Doc = {
  id: string;
  name: string;
  size: number;
  role: Role;
  pages: string[];
  hash: string;
  inspection?: {
    metadata: Record<string, string>;
    comments: number;
    trackedChanges: number;
    links: { url: string; page?: number; label?: string }[];
    limitations: string[];
  };
  error?: string;
  ocr?: { pages: number[]; language: string; reviewed: true };
};
export type Expectations = {
  name: string;
  email: string;
  organization: string;
  maxMB: number;
  required: Role[];
};
export type Finding = {
  id: string;
  code: string;
  severity: "attention" | "review";
  title: string;
  detail: string;
  docId?: string;
  page?: number;
  quote?: string;
  related?: { docId: string; page: number; quote: string }[];
};
export const defaults: Expectations = {
  name: "",
  email: "",
  organization: "",
  maxMB: 5,
  required: ["resume"],
};
export const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
const contains = (text: string, value: string) =>
  ` ${normalize(text)} `.includes(` ${normalize(value)} `);
function containsName(text: string, name: string) {
  if (contains(text, name)) return true;
  const parts = normalize(name).split(" ");
  if (parts.length < 2) return false;
  // A surname-first record must still contain the complete, adjacent name.
  // Do not accept scattered tokens or initials as an identity match.
  return text.split(/\n/).some((line) => {
    const comma = line.indexOf(",");
    return (
      comma >= 0 &&
      normalize(line.slice(comma + 1) + " " + line.slice(0, comma)) ===
        normalize(name)
    );
  });
}
export function review(docs: Doc[], expected: Expectations): Finding[] {
  const results: Finding[] = [];
  const add = (f: Omit<Finding, "id">) =>
    results.push({
      ...f,
      id: `${f.docId || "pack"}:${f.code}:${results.length}`,
    });
  for (const role of expected.required)
    if (!docs.some((d) => d.role === role))
      add({
        code: "missing",
        severity: "attention",
        title: `Missing ${roles[role].toLowerCase()}`,
        detail:
          "This document is on your required list. Add it, or update your requirements.",
      });
  const hashes = new Map<string, string>();
  const emails = new Map<string, { doc: Doc; page: number }[]>();
  for (const doc of docs) {
    const base = { docId: doc.id };
    if (doc.size > expected.maxMB * 1024 * 1024)
      add({
        ...base,
        code: "size",
        severity: "attention",
        title: "File exceeds your size limit",
        detail: `${(doc.size / 1024 / 1024).toFixed(2)} MB exceeds the ${expected.maxMB} MB limit you set.`,
      });
    if (doc.hash && hashes.has(doc.hash))
      add({
        ...base,
        code: "duplicate",
        severity: "review",
        title: "The same file appears twice",
        detail: `The contents match ${hashes.get(doc.hash)}, even if the filenames differ.`,
      });
    if (doc.hash) hashes.set(doc.hash, doc.name);
    if (doc.error) {
      add({
        ...base,
        code: "unreadable",
        severity: "attention",
        title: "Contents could not be checked",
        detail: doc.error,
      });
      continue;
    }
    const text = doc.pages.join("\n");
    if (!text.trim()) {
      add({
        ...base,
        code: "no-text",
        severity: "attention",
        title: "No readable text was found",
        detail:
          "This may be a scan or image-only PDF. Review it manually; content checks were not performed.",
      });
      continue;
    }
    const applicantEmails = new Set(
      contactCandidates(doc, "email").map((f) => f.value),
    );
    doc.pages.forEach((page, index) => {
      if (!page.trim())
        add({
          ...base,
          page: index + 1,
          code: "page-no-text",
          severity: "review",
          title: "A page has no readable text",
          detail:
            "This page may contain an image or scan. Inspect it manually; its contents were not checked.",
        });
      const placeholders = [
        ...page.matchAll(
          /\[(?:your|company|hiring manager|job title|insert|full|recipient|name|date|email|address|position|organization)[^\]\n]{0,65}\]|<(?:your|company|hiring manager|job title|insert|full|recipient|name|date|email|address|position|organization)[^>\n]{0,65}>|\{\{[^}\n]{1,65}\}\}|\b(?:TBD|Lorem ipsum|X{4,})\b|\bTODO\b(?!\s+(?:app|application|list|project)\b)/gi,
        ),
      ];
      for (const match of placeholders
        .filter(
          (m) =>
            // Todo/to-do is a normal project name; only the explicit all-caps
            // task marker is a placeholder. Context also protects “TODO app”.
            m[0].toLowerCase() !== "todo" || m[0] === "TODO",
        )
        .slice(0, 12))
        add({
          ...base,
          code: "placeholder",
          severity: "attention",
          title: "An unfinished placeholder remains",
          detail: `Replace “${match[0]}” before submitting.`,
          page: index + 1,
          quote: page.slice(
            Math.max(0, match.index! - 70),
            match.index! + match[0].length + 90,
          ),
        });
      const seen = new Set<string>();
      for (const match of page.matchAll(
        /[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9.-]*[A-Z0-9])?\.[A-Z]{2,}/gi,
      )) {
        const email = match[0].toLowerCase();
        if (seen.has(email)) continue;
        seen.add(email);
        emails.set(email, [
          ...(emails.get(email) || []),
          { doc, page: index + 1 },
        ]);
        const isContact = applicantEmails.has(email);
        if (
          expected.email.trim() &&
          isContact &&
          email !== expected.email.trim().toLowerCase()
        )
          add({
            ...base,
            code: "email",
            severity: "review",
            title: "Contact email differs from your details",
            detail: `Expected ${expected.email.trim()}; found ${match[0]}. This could be another person's details or an intentional alternative.`,
            page: index + 1,
            quote: page.slice(
              Math.max(0, match.index! - 40),
              match.index! + match[0].length + 40,
            ),
          });
      }
    });
    if (expected.name.trim() && !containsName(text, expected.name))
      add({
        ...base,
        code: "name",
        severity: "review",
        title: "Your expected name was not found",
        detail: `“${expected.name.trim()}” was not found as a complete phrase or a surname-first comma record. Check initials, spelling and whether this is the correct person's file.`,
        page: 1,
        quote: doc.pages[0].slice(0, 240),
      });
    if (
      doc.role === "cover-letter" &&
      expected.organization.trim() &&
      !contains(text, expected.organization)
    )
      add({
        ...base,
        code: "organization",
        severity: "review",
        title: "Target organization was not found",
        detail: `This cover letter does not contain “${expected.organization.trim()}”. Check that it is tailored to the intended recipient.`,
        page: 1,
        quote: doc.pages[0].slice(0, 300),
      });
  }
  if (!expected.email.trim() && emails.size > 1)
    add({
      code: "multiple-emails",
      severity: "review",
      title: "Several email addresses appear in this pack",
      detail: `Found ${[...emails.keys()].join(", ")}. Some may belong to recipients or referees. Set your expected email to check contact fields precisely.`,
    });
  return results;
}
export function reportText(
  docs: Doc[],
  expected: Expectations,
  findings: Finding[],
  acknowledged: string[],
) {
  const lines = [
    "LastLook document review",
    new Date().toISOString(),
    "",
    "Expected details",
    `Name: ${expected.name || "Not checked"}`,
    `Email: ${expected.email || "Not checked"}`,
    `Organization (cover letters): ${expected.organization || "Not checked"}`,
    `File limit: ${expected.maxMB} MB`,
    "",
    `Files: ${docs.length}`,
    ...docs.map(
      (d) =>
        `${d.name} — ${roles[d.role]} — ${d.error ? "Unreadable" : `${d.pages.length} page(s)${d.ocr ? " — OCR text reviewed/edited by user" : ""}`}`,
    ),
    "",
    `Findings: ${findings.length}`,
  ];
  findings.forEach((f) =>
    lines.push(
      "",
      `[${acknowledged.includes(f.id) ? "Acknowledged" : "Open"}] ${f.title}`,
      f.detail,
      f.docId
        ? `File: ${docs.find((d) => d.id === f.docId)?.name}, page: ${f.page || "N/A"}`
        : "Requirement / pack-level check",
      f.quote || "",
      ...(f.related || []).flatMap((r) => [
        `Compared with: ${docs.find((d) => d.id === r.docId)?.name || r.docId}, page/section ${r.page}`,
        r.quote,
      ]),
    ),
  );
  return [
    ...lines,
    "",
    "Automated checks have limited coverage. OCR-assisted text may contain recognition or user edits. Unreadable scans, signatures, authenticity, eligibility, acceptance and live links are not verified. Acknowledgement does not resolve or remove a finding.",
  ].join("\n");
}
