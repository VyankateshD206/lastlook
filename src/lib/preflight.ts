import { consistency } from "./consistency";
import { hygiene } from "./inspection";
import { checkRule, type Rule } from "./requirements";
import { review, type Doc, type Expectations, type Finding } from "./review";
export type Preflight = {
  findings: Finding[];
  passed: string[];
  coverage: string[];
};
export function preflight(
  docs: Doc[],
  expected: Expectations,
  rules: Rule[],
): Preflight {
  const cross = consistency(docs, expected);
  const baseline = review(docs, expected);
  const findings = baseline.slice(0, 250);
  let limited = baseline.length > findings.length;
  const passed = [...cross.passed],
    coverage = [...cross.coverage];
  const add = (f: Omit<Finding, "id">) => {
    if (findings.length >= 250) {
      limited = true;
      return;
    }
    findings.push({
      ...f,
      id: `${f.docId || "pack"}:${f.code}:${findings.length}`,
    });
  };
  cross.findings.forEach(add);
  docs.forEach((d) => hygiene(d).forEach(add));
  for (const rule of rules) {
    const result = checkRule(rule, docs);
    if (result.status === "pass")
      passed.push(`${rule.source}: ${result.detail}`);
    else
      add({
        code: "requirement",
        severity: result.status === "attention" ? "attention" : "review",
        title: rule.confirmed
          ? "A checklist requirement needs review"
          : "A checklist suggestion has not been applied",
        detail: `${rule.source} — ${result.detail}`,
      });
  }
  for (const role of expected.required)
    if (docs.some((d) => d.role === role))
      passed.push(`Required ${role} is attached (presence check).`);
  if (docs.length && docs.every((d) => d.size <= expected.maxMB * 1024 * 1024))
    passed.push(`All files are within your ${expected.maxMB} MB size limit.`);
  if (
    docs.length &&
    docs.every(
      (d) => !d.error && d.pages.length > 0 && d.pages.every((p) => p.trim()),
    )
  )
    passed.push("Readable text is available in every uploaded file and page.");
  const contactDocs = docs.filter(
    (d) => !d.error && d.pages.some((p) => p.trim()),
  );
  if (
    !contactDocs.some((d) => d.role === "resume") ||
    (contactDocs.filter((d) => d.role === "resume").length < 2 &&
      !contactDocs.some((d) => d.role === "cover-letter"))
  )
    coverage.push(
      "Cross-file contact comparison needs two readable résumés, or a résumé and cover letter. Each field needs one unambiguous applicant value in both files.",
    );
  coverage.push(
    "Recipient checks use explicit recipient/application phrases and joining intent across readable files; company-specific praise is checked in cover letters. Historical employers and ordinary tool mentions are not recipient evidence; aliases and less structured wording need manual review.",
    "Figure/appendix checks cover extracted captions and headings in files marked Other document. Image-only captions and references to separate attachments need manual review.",
    "Link checks are local syntax and annotation checks. Remote availability, eligibility and document authenticity are not verified.",
  );
  docs.forEach((d) =>
    d.inspection?.limitations.forEach((note) =>
      coverage.push(`${d.name}: ${note}`),
    ),
  );
  if (limited) {
    findings.push({
      id: "pack:report-limit",
      code: "report-limit",
      severity: "attention",
      title: "The report reached its finding limit",
      detail:
        "Only the first 250 findings are included. Additional findings were omitted. Correct flagged files and rerun; this report is incomplete.",
    });
    coverage.push(
      "Finding output is limited to 250 plus the limit warning. This report does not include every detected issue.",
    );
  }
  return {
    findings: findings.map((f) => ({
      ...f,
      title: f.title.slice(0, 200),
      detail: f.detail.slice(0, 2500),
      quote: f.quote?.slice(0, 1000),
      related: f.related?.map((r) => ({ ...r, quote: r.quote.slice(0, 1000) })),
    })),
    passed,
    coverage,
  };
}
