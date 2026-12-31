import { normalize, type Doc, type Finding } from "./review.ts";

export function recipientChecks(
  doc: Doc,
  target: string,
  includePraise = true,
): Omit<Finding, "id">[] {
  const findings: Omit<Finding, "id">[] = [];
  const seen = new Set<string>();
  // Capitalized organization phrases, not a fixed company-name dictionary.
  const org =
    "([\\p{Lu}][\\p{L}\\p{N}&\\-]*(?:[ \\t]+(?:(?:of|the|and)[ \\t]+)?[\\p{Lu}][\\p{L}\\p{N}&\\-]*){0,7})";
  const patterns = [
    {
      kind: "recipient",
      pattern:
        /(?:^|\n)\s*(?:To|Company|Organization|University)\s*:\s*([^\n]{2,100})|\b(?:applying|application)\s+(?:for\s+[^.\n]{1,65}?\s+)?(?:at|to|with)\s+([\p{Lu}][\p{L}\p{N}& .'-]{1,70}?)(?=[,.!;\n]|$)/gu,
    },
    {
      kind: "praise",
      pattern: new RegExp(
        "\\bI[ \\t]+(?:(?:have[ \\t]+)?(?:always|long)[ \\t]+)?(?:admir(?:e|ed)|respect|am impressed by|am inspired by)[ \\t]+" +
          org,
        "gu",
      ),
    },
    {
      kind: "praise",
      pattern: new RegExp(
        org +
          "[’']s[ \\t]+(?:mission|vision|commitment|culture|leadership|innovation|dedication|values)\\b",
        "gu",
      ),
    },
    {
      kind: "intent",
      pattern: new RegExp(
        "\\b(?:I (?:hope to|want to|would (?:love|like) to|am excited to)|opportunity to|look forward to)[ \\t]+(?:join|joining|contribute to|work at|work for|working at|working for)[ \\t]+" +
          org,
        "gu",
      ),
    },
  ];
  doc.pages.forEach((page, i) => {
    if (findings.length >= 32) return;
    for (const { kind, pattern } of patterns)
      for (const m of page.matchAll(pattern)) {
        if (kind === "praise" && !includePraise) continue;
        const candidate = (m[1] || m[2]).trim().replace(/[.,]+$/, "");
        const key = normalize(candidate);
        if (
          !key ||
          /@|https?:\/\//i.test(candidate) ||
          seen.has(key) ||
          ` ${key} `.includes(` ${normalize(target)} `)
        )
          continue;
        const before = page.slice(Math.max(0, m.index! - 100), m.index!);
        // Work history and past ambitions are not current recipient intent.
        if (
          kind !== "recipient" &&
          /\b(?:previously|formerly|used to|past role|when I|while I|worked|wanted to|hoped to)\b[^.!?\n]*$/i.test(
            before,
          )
        )
          continue;
        seen.add(key);
        findings.push({
          code: "recipient-leak",
          severity: "review",
          docId: doc.id,
          page: i + 1,
          quote: page.slice(
            Math.max(0, m.index! - 45),
            m.index! + m[0].length + 100,
          ),
          title: "A recipient differs from your target",
          detail: `This letter ${kind === "recipient" ? "addresses or applies to" : kind === "praise" ? "praises" : "expresses interest in joining"} “${candidate}”, while your target is “${target.trim()}”. It may be left over from another application, even if the target appears elsewhere. Review the excerpt: aliases, comparisons and intentional references can explain a warning.`,
        });
        if (findings.length >= 32) return;
      }
  });
  return findings;
}
