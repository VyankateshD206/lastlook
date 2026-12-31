import { it, expect } from "vitest";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { buildBundle } from "../src/lib/bundle";
import { bundleNames } from "../src/lib/bundle-names";
import type { Doc } from "../src/lib/review";
const doc = (name: string): Doc => ({
  id: name,
  name,
  role: "resume",
  size: 100,
  pages: ["Alex Morgan"],
  hash: name,
});
it("builds safe deterministic filenames without collisions or path traversal", () => {
  expect(
    bundleNames(
      [doc("a.pdf"), doc("b.pdf"), doc("c.docx")],
      "../../Alex Morgan",
    ),
  ).toEqual([
    "Alex_Morgan_Resume.pdf",
    "Alex_Morgan_Resume_2.pdf",
    "Alex_Morgan_Resume.docx",
  ]);
});
it("exports renamed PDF copies, report and manifest while leaving input bytes intact", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  pdf.setAuthor("Internal Author");
  pdf.setTitle("Draft template");
  const source = await pdf.save();
  const file = new File([source as Uint8Array<ArrayBuffer>], "resume.pdf");
  const blob = await buildBundle({
    files: [{ doc: doc(file.name), file }],
    name: "Alex Morgan",
    cleanProperties: true,
    report: "Original preflight",
    checklist: { rules: [] },
  });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const copied = await PDFDocument.load(
    await zip.file("documents/Alex_Morgan_Resume.pdf")!.async("uint8array"),
    { updateMetadata: false },
  );
  expect(copied.getAuthor()).toBeUndefined();
  expect(copied.getTitle()).toBeUndefined();
  expect(copied.getPageCount()).toBe(1);
  expect((await PDFDocument.load(await file.arrayBuffer())).getAuthor()).toBe(
    "Internal Author",
  );
  expect(await zip.file("preflight-report.txt")!.async("string")).toBe(
    "Original preflight",
  );
  expect(await zip.file("bundle-manifest.json")!.async("string")).toContain(
    "not full redaction",
  );
});
it("clears supported Word properties without removing comments or accepting changes", async () => {
  const source = new JSZip();
  source.file(
    "word/document.xml",
    "<document>Keep text and revisions</document>",
  );
  source.file("word/comments.xml", "<comments>Review this</comments>");
  source.file(
    "docProps/core.xml",
    "<properties><creator>Internal</creator></properties>",
  );
  const file = new File(
    [
      (await source.generateAsync({
        type: "uint8array",
      })) as Uint8Array<ArrayBuffer>,
    ],
    "resume.docx",
  );
  const blob = await buildBundle({
    files: [{ doc: doc(file.name), file }],
    name: "Alex",
    cleanProperties: true,
    report: "Report",
    checklist: {},
  });
  const bundle = await JSZip.loadAsync(await blob.arrayBuffer());
  const copied = await JSZip.loadAsync(
    await bundle.file("documents/Alex_Resume.docx")!.async("uint8array"),
  );
  expect(await copied.file("docProps/core.xml")!.async("string")).not.toContain(
    "Internal",
  );
  expect(await copied.file("word/comments.xml")!.async("string")).toContain(
    "Review this",
  );
  expect(await copied.file("word/document.xml")!.async("string")).toContain(
    "Keep text and revisions",
  );
});
