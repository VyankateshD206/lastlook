import { expect, it } from "vitest";
import { checkOriginality } from "../src/lib/originality";
import type { Doc } from "../src/lib/review";
const doc = (text: string, pages = [text]): Doc => ({
  id: "x",
  name: "essay.pdf",
  size: 100,
  role: "other",
  pages,
  hash: "x",
});
it("finds normalized matches with verbatim source evidence", () => {
  const text = "These eight words form a complete matching sentence today.";
  const r = checkOriginality([doc(text)], text.toUpperCase())[0];
  expect(r.overlapPercent).toBe(100);
  expect(r.passages[0].quote).toBe(text.slice(0, -1));
  expect(r.passages[0].sourceQuote).toBe(text.toUpperCase().slice(0, -1));
});
it("does not double count overlapping windows", () => {
  const text = "one two three four five six seven eight nine ten eleven twelve";
  expect(checkOriginality([doc(text)], text)[0].matchedWords).toBe(12);
});
it("keeps unrelated text unmatched and requires eight source words", () => {
  expect(
    checkOriginality(
      [doc("A different and completely unrelated sentence is present here.")],
      "one two three four five six seven eight",
    )[0].overlapPercent,
  ).toBe(0);
  expect(checkOriginality([doc("hello")], "hello")[0].status).toBe(
    "not-checked",
  );
});
it("does not infer authorship from the absence or presence of self references", () => {
  const r = checkOriginality(
    [doc("As an AI language model, I cannot browse the internet.")],
    "",
  )[0];
  expect(r.writingSignals.length).toBe(2);
  expect(r.writingSignals[0].explanation).toContain("does not establish");
  expect(r.status).toBe("not-checked");
});
it("marks partially unreadable documents incomplete", () => {
  expect(
    checkOriginality(
      [doc("", ["one two three four five six seven eight", ""])],
      "one two three four five six seven eight",
    )[0].status,
  ).toBe("not-checked");
});
