export type EvidenceRange = { start: number; end: number };
function compact(text: string) {
  const offsets: number[] = [];
  let value = "";
  for (let i = 0; i < text.length; i++) {
    const char = /\s/.test(text[i]) ? " " : text[i];
    if (char === " " && value.endsWith(" ")) continue;
    value += char;
    offsets.push(i);
  }
  return { value, offsets };
}
/** Match unique evidence only. Repeated text must not imply a verified location. */
export function locateEvidence(
  text: string,
  quote?: string,
): EvidenceRange | null {
  if (!quote?.trim()) return null;
  const source = compact(text),
    needle = compact(quote).value.trim();
  const index = source.value.indexOf(needle);
  if (index < 0 || source.value.indexOf(needle, index + 1) !== -1) return null;
  return {
    start: source.offsets[index],
    end: source.offsets[index + needle.length - 1] + 1,
  };
}
export function overlapsEvidence(
  start: number,
  end: number,
  range: EvidenceRange | null,
) {
  return !!range && start < range.end && end > range.start;
}
