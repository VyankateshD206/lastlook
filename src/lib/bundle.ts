import JSZip from "jszip";
import { PDFDocument, PDFName, PDFRef } from "pdf-lib";
import { XMLSerializer } from "@xmldom/xmldom";
import { xmlDocument } from "./inspection";
import type { Doc } from "./review";
export type BundleInput = {
  files: { doc: Doc; file: File }[];
  name: string;
  cleanProperties: boolean;
  report: string;
  checklist: unknown;
};
import { bundleNames } from "./bundle-names";
async function cleaned(file: File) {
  const bytes = await file.arrayBuffer();
  if (file.name.toLowerCase().endsWith(".pdf")) {
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    const infoRef = pdf.context.trailerInfo.Info;
    if (infoRef instanceof PDFRef) pdf.context.delete(infoRef);
    pdf.context.trailerInfo.Info = undefined;
    const metadataRef = pdf.catalog.get(PDFName.of("Metadata"));
    if (metadataRef instanceof PDFRef) pdf.context.delete(metadataRef);
    pdf.catalog.delete(PDFName.of("Metadata"));
    return {
      bytes: await pdf.save(),
      scope:
        "Removed PDF document Info and catalog XMP properties. Annotations, attachments and embedded/visible content are retained; this is not full redaction. Rewriting may invalidate digital signatures.",
    };
  }
  if (file.name.toLowerCase().endsWith(".docx")) {
    const zip = await JSZip.loadAsync(bytes);
    const expanded = Object.values(zip.files).reduce(
      (sum, entry) =>
        sum +
        ((entry as unknown as { _data?: { uncompressedSize?: number } })._data
          ?.uncompressedSize || 0),
      0,
    );
    if (expanded > 50 * 1024 * 1024)
      throw Error("DOCX expansion limit exceeded");
    for (const path of ["docProps/core.xml", "docProps/custom.xml"]) {
      const entry = zip.file(path);
      if (!entry) continue;
      const root = xmlDocument(await entry.async("string"));
      while (root.documentElement.firstChild)
        root.documentElement.removeChild(root.documentElement.firstChild);
      zip.file(path, new XMLSerializer().serializeToString(root));
    }
    const app = zip.file("docProps/app.xml");
    if (app) {
      const root = xmlDocument(await app.async("string"));
      for (const tag of ["Template", "Company", "Manager"])
        for (const node of Array.from(root.getElementsByTagNameNS("*", tag)))
          node.parentNode?.removeChild(node);
      zip.file("docProps/app.xml", new XMLSerializer().serializeToString(root));
    }
    return {
      bytes: await zip.generateAsync({ type: "uint8array" }),
      scope:
        "Cleared DOCX core/custom properties and Template/Company/Manager app properties. Comments, revisions and embedded content remain; resolve them in Word.",
    };
  }
  return { bytes, scope: "Plain text copied unchanged." };
}
export async function buildBundle(
  input: BundleInput,
  progress: (message: string) => void = () => {},
) {
  if (
    input.files.length > 10 ||
    input.files.some(({ file }) => file.size > 20 * 1024 * 1024)
  )
    throw Error(
      "Bundle export supports up to 10 files, each at most 20 MB. Remove unsupported files first.",
    );
  const zip = new JSZip(),
    names = bundleNames(
      input.files.map((f) => f.doc),
      input.name,
    );
  const manifest: {
    original: string;
    exported: string;
    scope: string;
    ocr?: Doc["ocr"];
  }[] = [];
  for (const [i, { doc, file }] of input.files.entries()) {
    progress(`Preparing ${i + 1} of ${input.files.length}: ${doc.name}`);
    let bytes: ArrayBuffer | Uint8Array,
      scope = "Original bytes preserved; filename changed only.";
    if (input.cleanProperties && !doc.error) {
      try {
        const result = await cleaned(file);
        bytes = result.bytes;
        scope = result.scope;
      } catch {
        bytes = await file.arrayBuffer();
        scope =
          "Property cleanup FAILED. Original bytes retained. Inspect this file before submitting.";
      }
    } else {
      bytes = await file.arrayBuffer();
      if (input.cleanProperties && doc.error)
        scope =
          "Property cleanup skipped: document could not be read. Original bytes retained.";
    }
    zip.file(`documents/${names[i]}`, bytes);
    manifest.push({
      original: doc.name,
      exported: `documents/${names[i]}`,
      scope,
      ocr: doc.ocr,
    });
  }
  zip.file("preflight-report.txt", input.report);
  zip.file(
    "application-checklist.json",
    JSON.stringify(input.checklist, null, 2),
  );
  zip.file(
    "bundle-manifest.json",
    JSON.stringify(
      {
        tool: "LastLook",
        createdAt: new Date().toISOString(),
        files: manifest,
        note: "The preflight report describes the uploaded originals. Exported copies are not automatically rechecked. OCR edits are used for checks only and do not rewrite image PDFs. Re-upload exported copies to inspect them. This ZIP may contain personal information.",
      },
      null,
      2,
    ),
  );
  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 3 },
  });
}
