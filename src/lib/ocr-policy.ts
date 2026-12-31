import type { Doc } from "./review";
export function parseOcrPages(value: string, total: number): number[] {
  const selected = new Set<number>();
  for (const part of value.replaceAll("–", "-").split(",")) {
    const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) throw Error("Enter page numbers such as 1,3-5.");
    const start = Number(match[1]),
      end = Number(match[2] || match[1]);
    if (start < 1 || end < start || end > total)
      throw Error(`Choose pages between 1 and ${total}.`);
    if (end - start > 10) throw Error("Read up to 10 pages per run.");
    for (let i = start; i <= end; i++) selected.add(i - 1);
  }
  if (!selected.size || selected.size > 10)
    throw Error("Choose between 1 and 10 pages per run.");
  return [...selected].sort((a, b) => a - b);
}
export function applyReviewedOcr(
  doc: Doc,
  pages: { index: number; text: string }[],
  language: string,
): Doc {
  if (
    !pages.length ||
    pages.some(
      (p) =>
        !Number.isInteger(p.index) ||
        p.index < 0 ||
        p.index >= doc.pages.length,
    )
  )
    throw Error("OCR pages do not match this document.");
  const next: Doc = {
    ...doc,
    id: crypto.randomUUID(),
    pages: [...doc.pages],
    ocr: {
      pages: [
        ...new Set([
          ...(doc.ocr?.pages || []),
          ...pages.map((p) => p.index + 1),
        ]),
      ].sort((a, b) => a - b),
      language,
      reviewed: true,
    },
  };
  for (const p of pages) next.pages[p.index] = p.text;
  return next;
}
