import type { Doc } from "./review";

export function contactCandidates(doc: Doc, kind: "email" | "phone") {
  const out: { value: string; label: string; page: number; quote: string }[] =
    [];
  for (const [i, page] of doc.pages.entries()) {
    const pattern =
      kind === "email"
        ? /[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9.-]*[A-Z0-9])?\.[A-Z]{2,}/gi
        : /(?<![\p{L}\p{N}])\+?\(?\d[\d ().-]{5,24}\d\)?(?![\p{L}\p{N}])/gu;
    const headerEnd = page.search(
      /(?:^|\n)\s*(?:dear\b|references?\b|referees?\b|education\b|experience\b|projects\b|skills\b)/i,
    );
    for (const m of page.matchAll(pattern)) {
      const index = m.index!;
      if (
        /(?:^|\n)\s*(?:references?|referees?)\s*:?\s*\n/i.test(
          page.slice(0, index),
        )
      )
        continue;
      const before = page.slice(Math.max(0, index - 80), index);
      const lineBefore = before.split("\n").at(-1)!;
      if (
        /\b(?:reference|referee|recipient|to|fax|student\s*id|roll\s*(?:no|number)?)\s*[:.]?\s*$/i.test(
          lineBefore,
        )
      )
        continue;
      const labeled = (
        kind === "email"
          ? /(?:e-?mail|contact)\s*:?\s*$/i
          : /(?:phone|mobile|tel(?:ephone)?|contact)\s*[:.]?\s*$/i
      ).test(lineBefore);
      const header =
        i === 0 &&
        index < 600 &&
        (headerEnd < 0 || index < headerEnd) &&
        (doc.role === "resume" || doc.role === "cover-letter");
      if (!labeled && !header) continue;
      const value =
        kind === "email" ? m[0].toLowerCase() : m[0].replace(/\D/g, "");
      if (kind === "phone") {
        // Unlabeled local contact numbers need 10–15 digits. Shorter numbers
        // require a label; calendar dates and identifiers are never inferred.
        if (
          value.length < (labeled ? 7 : 10) ||
          value.length > 15 ||
          /\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b/.test(m[0])
        )
          continue;
      }
      out.push({
        value,
        label: m[0],
        page: i + 1,
        quote: page.slice(Math.max(0, index - 45), index + m[0].length + 65),
      });
      if (out.length >= 33) return out; // Ambiguous, bounded, never guess.
    }
  }
  return [...new Map(out.map((f) => [f.value, f])).values()];
}

export function resumeDetails(docs: Doc[]) {
  const names = new Set<string>(),
    emails = new Set<string>();
  for (const doc of docs.filter((d) => d.role === "resume" && !d.error)) {
    const contacts = contactCandidates(doc, "email");
    // Only one applicant contact, near the name, is safe to suggest.
    if (contacts.length !== 1 || contacts[0].page !== 1) continue;
    emails.add(contacts[0].value);
    const header = (doc.pages[0] || "")
      .split(contacts[0].label)[0]
      .slice(0, 400);
    for (const line of header.split("\n").slice(0, 6)) {
      const name = line.trim().replace(/^name\s*:\s*/i, "");
      if (
        /\b(?:resume|curriculum|vitae|engineer|developer|designer|student|university|college|contact|education|experience|skills|projects|summary|profile)\b/i.test(
          name,
        )
      )
        continue;
      if (
        !/^[\p{L}][\p{L} .,'’\-]{2,79}$/u.test(name) ||
        name.split(/\s+/).length < 2 ||
        name.split(/\s+/).length > 5
      )
        continue;
      const ordered = name.includes(",")
        ? name
            .split(",")
            .reverse()
            .map((s) => s.trim())
            .join(" ")
        : name;
      names.add(ordered);
      break;
    }
  }
  return {
    name: names.size === 1 ? [...names][0] : "",
    email: emails.size === 1 ? [...emails][0] : "",
  };
}
