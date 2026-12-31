import { documentJob } from "./document-client";
import type { Doc } from "./review";
import { detectRole } from "./document-type";
export async function parseFile(file: File): Promise<Doc> {
  try {
    return await documentJob<Doc>("parse", file);
  } catch (e) {
    return {
      id: crypto.randomUUID(),
      name: file.name,
      size: file.size,
      role: detectRole(file.name),
      pages: [],
      hash: "",
      error: e instanceof Error ? e.message : "Document processing failed.",
    };
  }
}
