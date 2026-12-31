import type { Role } from "./review";

export function detectRole(name: string, pages: string[] = []): Role {
  const text = pages.join("\n").slice(0, 16000);
  // Prefer recognizable contents over a misleading filename. Unknown files
  // remain “Other”; the editable select is always the user's final choice.
  if (
    /\b(?:academic\s+transcript|transcript\s+of\s+(?:records|grades)|grade\s+(?:sheet|report))\b/i.test(
      text,
    ) ||
    (/\b(?:CPI|CGPA|GPA|grade point average)\b/i.test(text) &&
      /\b(?:credits?\s+(?:earned|attempted)|course\s+(?:code|title)|semester\s+(?:grade|credits?))\b/i.test(
        text,
      ))
  )
    return "transcript";
  if (
    /\bcover\s+letter\b/i.test(text) ||
    (/\bdear\s+[\p{L}]/iu.test(text) &&
      /\b(?:applying|application|sincerely|regards|yours faithfully)\b/i.test(
        text,
      ))
  )
    return "cover-letter";
  const sections =
    text.match(
      /(?:^|\n)\s*(?:education|(?:work\s+)?experience|projects|(?:technical\s+)?skills|achievements|publications)\s*(?::|\n|$)/gi,
    ) || [];
  if (
    new Set(sections.map((s) => s.trim().toLowerCase())).size >= 2 ||
    /\bcurriculum vitae\b/i.test(text)
  )
    return "resume";
  if (/cover[ _-]?(?:letter)?/i.test(name)) return "cover-letter";
  if (/transcript|grade[ _-]?sheet/i.test(name)) return "transcript";
  if (/r[eé]sum[eé]|(?:^|[ _.-])cv(?:[ _.-]|$)/i.test(name)) return "resume";
  return "other";
}
