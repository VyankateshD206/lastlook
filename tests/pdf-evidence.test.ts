import { it, expect } from "vitest";
import { locateEvidence, overlapsEvidence } from "../src/lib/pdf-evidence";
it("locates unique evidence with whitespace differences and original offsets", () => {
  const text = "Heading\nAlex   Morgan\nEmail: alex@example.com";
  const range = locateEvidence(text, "Alex Morgan");
  expect(text.slice(range!.start, range!.end)).toBe("Alex   Morgan");
});
it("does not invent a location for absent, empty or repeated text", () => {
  expect(locateEvidence("hello hello", "hello")).toBeNull();
  expect(locateEvidence("hello", "absent")).toBeNull();
  expect(locateEvidence("hello", "")).toBeNull();
});
it("limits highlighting to segments that overlap evidence", () => {
  expect(overlapsEvidence(0, 5, { start: 5, end: 10 })).toBe(false);
  expect(overlapsEvidence(6, 9, { start: 5, end: 10 })).toBe(true);
  expect(overlapsEvidence(6, 9, null)).toBe(false);
});
