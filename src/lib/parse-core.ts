import * as pdfjs from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
import type { Doc, Role } from "./review";
import { emptyInspection, inspectDocx } from "./inspection";
const MAX_BYTES = 20 * 1024 * 1024;
export async function parseFile(file: File): Promise<Doc> {
  const doc: Doc = {
    id: crypto.randomUUID(),
    name: file.name,
    size: file.size,
    role: /cover/i.test(file.name)
      ? "cover-letter"
      : /transcript/i.test(file.name)
        ? "transcript"
        : /resume|cv\b/i.test(file.name)
          ? "resume"
          : ("other" as Role),
    pages: [],
    hash: "",
    inspection: emptyInspection(),
  };
  try {
    if (file.size > MAX_BYTES)
      throw Error("Files above 20 MB are not supported. Use a smaller file.");
    const buffer = await file.arrayBuffer();
    doc.hash = [
      ...new Uint8Array(await crypto.subtle.digest("SHA-256", buffer)),
    ]
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("");
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (extension === "pdf") {
      if (!new TextDecoder().decode(buffer.slice(0, 1024)).includes("%PDF-"))
        throw Error(
          "This file does not have a PDF header. Renaming a file does not convert it to PDF.",
        );
      const task = pdfjs.getDocument({ data: buffer, useSystemFonts: true });
      task.onPassword = () => {
        void task.destroy();
      };
      const pdf = await task.promise;
      try {
        if (pdf.numPages > 40)
          throw Error(
            "PDFs above 40 pages are not supported. Split this file before reviewing.",
          );
        try {
          const { info, metadata } = await pdf.getMetadata();
          for (const key of ["Author", "Title", "Subject", "Keywords"]) {
            const value = (info as Record<string, unknown>)[key];
            if (typeof value === "string" && value.trim())
              doc.inspection!.metadata[key] = value.slice(0, 300);
          }
          if (metadata)
            for (const key of ["dc:creator", "dc:title", "dc:description"]) {
              const value = metadata.get(key);
              if (value)
                doc.inspection!.metadata[key] = String(value).slice(0, 300);
            }
        } catch {
          doc.inspection!.limitations.push(
            "PDF properties could not be inspected.",
          );
        }
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          doc.pages.push(
            content.items
              .map((item) =>
                "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
              )
              .join(""),
          );
          try {
            const annotations = await page.getAnnotations();
            for (const annotation of annotations)
              if (
                annotation.subtype === "Link" &&
                (annotation.url || annotation.unsafeUrl)
              ) {
                if (doc.inspection!.links.length < 500)
                  doc.inspection!.links.push({
                    url: annotation.url || annotation.unsafeUrl,
                    page: i,
                  });
                else if (
                  !doc.inspection!.limitations.includes(
                    "Only the first 500 PDF link annotations were inspected.",
                  )
                )
                  doc.inspection!.limitations.push(
                    "Only the first 500 PDF link annotations were inspected.",
                  );
              }
          } catch {
            doc.inspection!.limitations.push(
              `Link annotations on page ${i} could not be inspected.`,
            );
          }
          page.cleanup();
        }
      } finally {
        await task.destroy();
      }
    } else if (extension === "docx") {
      const { default: JSZip } = await import("jszip");
      const zip = await JSZip.loadAsync(buffer);
      let expanded = 0;
      for (const entry of Object.values(zip.files)) {
        const size =
          (entry as unknown as { _data?: { uncompressedSize?: number } })._data
            ?.uncompressedSize || 0;
        expanded += size;
      }
      if (expanded > 50 * 1024 * 1024)
        throw Error("This DOCX expands beyond the 50 MB processing limit.");
      if (!zip.file("word/document.xml"))
        throw Error("This file is not a valid Word DOCX document.");
      try {
        doc.inspection = await inspectDocx(zip);
      } catch {
        doc.inspection!.limitations.push(
          "Word properties, comments, revisions or link inspection was incomplete.",
        );
      }
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ arrayBuffer: buffer });
      doc.pages = [result.value]; // DOCX reflows; section 1 is not a physical page.
    } else if (extension === "txt") {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      if (text.includes("\0"))
        throw Error(
          "This appears to contain binary data. Provide a UTF-8 text file.",
        );
      doc.pages = [text];
    } else
      throw Error("Unsupported format. Add a PDF, DOCX or UTF-8 TXT file.");
  } catch (e) {
    const message =
      e instanceof Error
        ? e.message
        : "Unable to read this file. Try an unencrypted copy.";
    doc.error = /dynamically imported|fetch.*module|Loading chunk/i.test(
      message,
    )
      ? "The document reader could not load. Reload LastLook and add this file again. If using the local preview, keep its server running."
      : message;
  }
  return doc;
}
