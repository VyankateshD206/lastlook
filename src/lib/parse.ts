import { documentJob } from "./document-client";
import type { Doc } from "./review";
export async function parseFile(file: File): Promise<Doc> {
  try {
    return await documentJob<Doc>("parse", file);
  } catch (e) {
    return {
      id: crypto.randomUUID(),
      name: file.name,
      size: file.size,
      role: /cover/i.test(file.name)
        ? "cover-letter"
        : /transcript/i.test(file.name)
          ? "transcript"
          : /resume|cv\b/i.test(file.name)
            ? "resume"
            : "other",
      pages: [],
      hash: "",
      error: e instanceof Error ? e.message : "Document processing failed.",
    };
  }
}
