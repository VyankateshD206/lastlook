import type { Doc } from "./review";
const safe = (name: string) =>
  name
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 100) || "Applicant";
export function bundleNames(docs: Doc[], name: string) {
  const used = new Map<string, number>();
  return docs.map((doc) => {
    const extension = doc.name.split(".").pop()?.toLowerCase();
    const ext =
      extension && ["pdf", "docx", "txt"].includes(extension)
        ? extension
        : "bin";
    const role =
      doc.role === "other"
        ? "Document"
        : doc.role === "cover-letter"
          ? "Cover_Letter"
          : doc.role === "resume"
            ? "Resume"
            : "Transcript";
    const stem = `${safe(name)}_${role}`,
      key = `${stem}.${ext}`.toLowerCase();
    const count = (used.get(key) || 0) + 1;
    used.set(key, count);
    return `${stem}${count > 1 ? `_${count}` : ""}.${ext}`;
  });
}
