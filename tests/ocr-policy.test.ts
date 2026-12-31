import { it, expect } from "vitest";
import { parseOcrPages, applyReviewedOcr } from "../src/lib/ocr-policy";
import type { Doc } from "../src/lib/review";
it("parses page ranges, deduplicates and sorts them", () =>
  expect(parseOcrPages("3,1-2,2", 5)).toEqual([0, 1, 2]));
it("rejects oversized, reversed and out of range OCR requests", () => {
  for (const value of ["0", "4-1", "41", "1-11", "abc", "1,"])
    expect(() => parseOcrPages(value, 40)).toThrow();
});
it("applies only reviewed pages and preserves native text and original fingerprints", () => {
  const doc: Doc = {
    id: "old",
    name: "scan.pdf",
    hash: "original-bytes",
    role: "resume",
    size: 20,
    pages: ["", "Keep native text"],
  };
  const next = applyReviewedOcr(
    doc,
    [{ index: 0, text: "Reviewed OCR text" }],
    "eng",
  );
  expect(next.id).not.toBe(doc.id);
  expect(next.hash).toBe(doc.hash);
  expect(next.pages).toEqual(["Reviewed OCR text", "Keep native text"]);
  expect(doc.pages[0]).toBe("");
  expect(next.ocr).toEqual({ pages: [1], language: "eng", reviewed: true });
});
it("does not manufacture text on blank pages and rejects foreign page indexes", () => {
  const doc: Doc = {
    id: "a",
    name: "a.pdf",
    hash: "a",
    role: "other",
    size: 20,
    pages: [""],
  };
  expect(applyReviewedOcr(doc, [{ index: 0, text: "" }], "eng").pages).toEqual([
    "",
  ]);
  expect(() =>
    applyReviewedOcr(doc, [{ index: 4, text: "x" }], "eng"),
  ).toThrow();
});
