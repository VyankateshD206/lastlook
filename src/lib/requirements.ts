import type { Doc, Role } from "./review";
import { roles } from "./review";
export type RuleKind =
  "required" | "excluded" | "words" | "pages" | "size" | "manual";
export type Rule = {
  id: string;
  kind: RuleKind;
  target: Role | "all";
  limit: number;
  source: string;
  confirmed: boolean;
  done: boolean;
};
export type RuleResult = {
  status: "pass" | "attention" | "not-checked";
  detail: string;
};
export const wordCount = (text: string) =>
  (
    text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’][\p{L}\p{M}\p{N}]+)*/gu) ||
    []
  ).length;
export function suggestRules(text: string): Rule[] {
  const out: Rule[] = [];
  const add = (
    kind: RuleKind,
    target: Rule["target"],
    limit: number,
    source: string,
  ) =>
    out.push({
      id: `rule-${out.length}`,
      kind,
      target,
      limit,
      source,
      confirmed: false,
      done: false,
    });
  // Split only at clear document-clause boundaries. A list such as
  // “Submit a resume and cover letter” remains one shared instruction.
  const clauses = text.split(/\n|(?<=[.!?])\s+|;\s*/).flatMap((line) => {
    const parts = line.split(
      /(?:,\s*|\s+(?:and|but|while|whereas)\s+)(?=(?:(?:a|the|your)\s+)?(?:r[eé]sum[eé]|cv\b|cover[ -]?letter|transcript)\s*(?::|must|should|is|maximum|max\b|up to|at most|no more|not|\d))|(?:,\s*|\s+(?:and|but|while|whereas)\s+)(?=(?:do not|don't|never|omit|exclude|submit|attach|include|provide)\b)/i,
    );
    // Rejoin a bare list only within this original sentence, never across
    // separate instructions or into a new positive/negative command.
    for (let i = 0; i < parts.length - 1; i++) {
      if (
        /^\s*(?:(?:a|the|your)\s+)?(?:r[eé]sum[eé]|cv|cover[ -]?letter|transcript)(?:\s*(?:,|and|or)\s*(?:r[eé]sum[eé]|cv|cover[ -]?letter|transcript))*\s*$/i.test(
          parts[i],
        ) &&
        /^(?:(?:a|the|your)\s+)?(?:r[eé]sum[eé]|cv\b|cover[ -]?letter|transcript)/i.test(
          parts[i + 1],
        )
      ) {
        parts.splice(i, 2, parts[i] + " and " + parts[i + 1]);
        i--;
      }
    }
    return parts;
  });
  for (const line of clauses.map((s) => s.trim()).filter(Boolean)) {
    let recognized = false;
    const mentioned: Role[] = [];
    if (/\br[eé]sum[eé]|\bcv\b/i.test(line)) mentioned.push("resume");
    if (/cover[ -]?letter/i.test(line)) mentioned.push("cover-letter");
    if (/transcript/i.test(line)) mentioned.push("transcript");
    const optional =
      /\b(?:not required|optional|need not|no need to|not necessary)\b/i.test(
        line,
      );
    const excluded =
      /\b(?:(?:do not|don't|must not|should not|never)\s+(?:include|attach|submit|provide)|omit|exclude)\b/i.test(
        line,
      );
    const limits = [
      ...line.matchAll(
        /(?:max(?:imum)?|at most|up to|no more than|not exceed|limit(?:ed)? to)[^\d\n]{0,25}(\d+(?:\.\d+)?)\s*(MB|KB|words?|pages?)\b|\b(\d+(?:\.\d+)?)\s*(MB|KB|words?|pages?)\s+(?:or fewer|or less|at most|maximum|max)\b/gi,
      ),
    ];
    // Negation/alternatives we cannot scope are manual, never required.
    const uncertain =
      optional ||
      /\b(?:unless|except|either|may|if)\b/i.test(line) ||
      (!excluded &&
        /\b(?:not|don't|never|without)\b/i.test(line) &&
        !/not exceed/i.test(line)) ||
      (mentioned.length > 1 && limits.length > 1);
    if (uncertain) {
      add("manual", "all", 0, line);
      continue;
    }
    if (
      excluded ||
      /\b(?:attach|submit|include|provide|required)\b/i.test(line)
    )
      for (const role of mentioned) {
        add(excluded ? "excluded" : "required", role, 0, line);
        recognized = true;
      }
    if (!excluded)
      for (const m of limits) {
        const unit = (m[2] || m[4]).toLowerCase();
        const kind = unit.startsWith("word")
          ? "words"
          : unit.startsWith("page")
            ? "pages"
            : "size";
        // Shared limits apply only to the explicitly listed document types.
        const targets: Rule["target"][] = mentioned.length
          ? mentioned
          : ["all"];
        for (const target of targets)
          add(
            kind,
            target,
            Number(m[1] || m[3]) / (unit === "kb" ? 1024 : 1),
            line,
          );
        recognized = true;
      }
    if (!recognized) add("manual", "all", 0, line);
  }
  return out.slice(0, 30);
}
export function checkRule(rule: Rule, docs: Doc[]): RuleResult {
  if (!rule.confirmed)
    return {
      status: "not-checked",
      detail: "Confirm this interpretation before it is checked.",
    };
  if (rule.kind === "manual")
    return {
      status: rule.done ? "pass" : "not-checked",
      detail: rule.done
        ? "Manually confirmed by you."
        : "Requires your manual review.",
    };
  const files =
    rule.target === "all" ? docs : docs.filter((d) => d.role === rule.target);
  if (rule.kind === "excluded")
    return {
      status: files.length ? "attention" : "pass",
      detail: files.length
        ? `${files.length} excluded file(s) assigned as ${rule.target === "all" ? "documents" : roles[rule.target]}. Remove them or review the instruction.`
        : `No ${rule.target === "all" ? "documents" : roles[rule.target]} attached, as instructed. Presence check only.`,
    };
  if (rule.kind === "required")
    return files.length
      ? {
          status: "pass",
          detail: `${files.length} file(s) assigned as ${rule.target === "all" ? "documents" : roles[rule.target]}. Presence only; contents need their own review.`,
        }
      : {
          status: "attention",
          detail: `No file is assigned as ${rule.target === "all" ? "a document" : roles[rule.target]}.`,
        };
  if (!Number.isFinite(rule.limit) || rule.limit <= 0)
    return { status: "not-checked", detail: "Enter a positive limit." };
  if (!files.length)
    return {
      status: "not-checked",
      detail: "No files match this rule’s document type.",
    };
  const values = files.map((d) => {
    if (rule.kind === "size") return { doc: d, value: d.size / (1024 * 1024) };
    if (d.error || !d.pages.length || d.pages.some((p) => !p.trim()))
      return { doc: d, error: "some contents could not be read" };
    if (rule.kind === "pages" && !d.name.toLowerCase().endsWith(".pdf"))
      return {
        doc: d,
        error: "physical page counts are supported for PDFs only",
      };
    return {
      doc: d,
      value:
        rule.kind === "words" ? wordCount(d.pages.join("\n")) : d.pages.length,
    };
  });
  const over = values.filter(
    (v) => v.value !== undefined && v.value > rule.limit,
  );
  const unreadable = values.filter((v) => v.error);
  const unit = rule.kind === "size" ? "MB" : rule.kind;
  const detail = values
    .map((v) =>
      v.error
        ? `${v.doc.name}: ${v.error}`
        : `${v.doc.name}: ${rule.kind === "size" ? v.value!.toFixed(2) : v.value} ${unit}`,
    )
    .join("; ");
  return {
    status: over.length
      ? "attention"
      : unreadable.length
        ? "not-checked"
        : "pass",
    detail: `${detail}. Limit: ${rule.limit} ${unit} per file.`,
  };
}
