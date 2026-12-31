import type { Doc } from "./review";
export type Passage = {
  page: number;
  quote: string;
  sourceQuote: string;
  words: number;
};
export type Originality = {
  docId: string;
  file: string;
  status: "checked" | "not-checked";
  reason?: string;
  totalWords: number;
  matchedWords: number;
  overlapPercent: number;
  passages: Passage[];
  writingSignals: { page: number; quote: string; explanation: string }[];
};
const tokens = (s: string) =>
  [...s.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)].map((m) => ({
    value: m[0].normalize("NFKC").toLowerCase(),
    start: m.index!,
    end: m.index! + m[0].length,
  }));
export function checkOriginality(docs: Doc[], source: string): Originality[] {
  const reference = tokens(source);
  const width = 8;
  const key = (items: ReturnType<typeof tokens>, i: number) =>
    items
      .slice(i, i + width)
      .map((t) => t.value)
      .join(" ");
  const index = new Map<string, number>();
  for (let i = 0; i <= reference.length - width; i++)
    if (!index.has(key(reference, i))) index.set(key(reference, i), i);
  return docs.map((doc) => {
    const out: Originality = {
      docId: doc.id,
      file: doc.name,
      status: "checked",
      totalWords: 0,
      matchedWords: 0,
      overlapPercent: 0,
      passages: [],
      writingSignals: [],
    };
    if (doc.error || !doc.pages.some((p) => p.trim())) {
      out.status = "not-checked";
      out.reason = "Readable text is unavailable.";
      return out;
    }
    for (const [p, text] of doc.pages.entries()) {
      const words = tokens(text);
      out.totalWords += words.length;
      const covered = new Set<number>();
      const groups: {
        start: number;
        end: number;
        ref: number;
        refEnd: number;
      }[] = [];
      for (let i = 0; i <= words.length - width; i++) {
        const r = index.get(key(words, i));
        if (r === undefined) continue;
        for (let j = i; j < i + width; j++) covered.add(j);
        const last = groups.at(-1);
        if (last && i <= last.end && r === last.ref + (i - last.start)) {
          last.end = i + width;
          last.refEnd = r + width;
        } else
          groups.push({ start: i, end: i + width, ref: r, refEnd: r + width });
      }
      out.matchedWords += covered.size;
      for (const group of groups)
        if (out.passages.length < 30)
          out.passages.push({
            page: p + 1,
            quote: text.slice(
              words[group.start].start,
              words[group.end - 1].end,
            ),
            sourceQuote: source.slice(
              reference[group.ref].start,
              reference[group.refEnd - 1].end,
            ),
            words: group.end - group.start,
          });
      for (const m of text.matchAll(
        /\bas an ai(?: language model| assistant)?\b|\bi (?:cannot|can't) (?:browse the internet|access real.time information)\b|\b(?:generated|written) by (?:ChatGPT|an AI)\b/gi,
      ))
        out.writingSignals.push({
          page: p + 1,
          quote: text.slice(
            Math.max(0, m.index! - 35),
            m.index! + m[0].length + 65,
          ),
          explanation:
            "Self-referential AI wording appears here. It may be quoted or intentionally disclosed; this does not establish who wrote the document.",
        });
    }
    if (reference.length < width) {
      out.status = "not-checked";
      out.reason = "Provide a reference with at least 8 words to compare.";
    }
    if (doc.pages.some((p) => !p.trim())) {
      out.status = "not-checked";
      out.reason =
        "Some pages contain no readable text. Results cover readable text only.";
    }
    out.overlapPercent = out.totalWords
      ? Math.round((100 * out.matchedWords) / out.totalWords)
      : 0;
    return out;
  });
}
