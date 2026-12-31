import { expect, it } from "vitest";
import {
  suggestRules,
  checkRule,
  wordCount,
  type Rule,
} from "../src/lib/requirements";
import type { Doc } from "../src/lib/review";
const doc: Doc = {
  id: "a",
  name: "letter.pdf",
  role: "cover-letter",
  size: 1024 * 1024,
  pages: ["one two three four"],
  hash: "a",
};
const rule: Rule = {
  id: "r",
  kind: "words",
  target: "cover-letter",
  limit: 3,
  source: "Maximum 3 words",
  confirmed: true,
  done: false,
};
it("suggests traceable requirements without silently confirming them", () => {
  const rules = suggestRules(
    "Submit a resume and cover letter.\nCover letter: maximum 250 words.\nFiles must not exceed 500 KB.\nUse your own words.",
  );
  expect(rules.map((r) => r.kind)).toEqual([
    "required",
    "required",
    "words",
    "size",
    "manual",
  ]);
  expect(rules.every((r) => !r.confirmed && r.source.length)).toBe(true);
  expect(rules[3].limit).toBe(500 / 1024);
});
it("requires confirmation and detects an exceeded word limit", () => {
  expect(checkRule({ ...rule, confirmed: false }, [doc]).status).toBe(
    "not-checked",
  );
  expect(checkRule(rule, [doc]).status).toBe("attention");
  expect(checkRule({ ...rule, limit: 4 }, [doc]).status).toBe("pass");
});
it("never invents physical DOCX page counts or readable scan content", () => {
  expect(
    checkRule({ ...rule, kind: "pages" }, [{ ...doc, name: "letter.docx" }])
      .status,
  ).toBe("not-checked");
  expect(checkRule(rule, [{ ...doc, pages: [""] }]).status).toBe("not-checked");
});
it("checks size independently from content and missing types", () => {
  expect(
    checkRule({ ...rule, kind: "size", limit: 1 }, [{ ...doc, error: "Scan" }])
      .status,
  ).toBe("pass");
  expect(
    checkRule({ ...rule, kind: "required", target: "transcript" }, [doc])
      .status,
  ).toBe("attention");
});
it("counts unicode words and treats contractions consistently", () =>
  expect(wordCount("I'm ready. नमस्ते दुनिया")).toBe(4));
it("does not carry a prohibition into separate instructions", () => {
  expect(
    suggestRules("Resume\nDo not include a transcript").map((r) => [
      r.kind,
      r.target,
    ]),
  ).toEqual([
    ["manual", "all"],
    ["excluded", "transcript"],
  ]);
  expect(
    suggestRules("Do not include a transcript, include a resume").map((r) => [
      r.kind,
      r.target,
    ]),
  ).toEqual([
    ["excluded", "transcript"],
    ["required", "resume"],
  ]);
});
it("treats a prohibited attachment as excluded and optional language as manual", () => {
  const rules = suggestRules(
    "Do not include a transcript. Transcript is not required.",
  );
  expect(rules.map((r) => r.kind)).toEqual(["excluded", "manual"]);
  const applied = { ...rules[0], confirmed: true };
  expect(checkRule(applied, []).status).toBe("pass");
  expect(checkRule(applied, [{ ...doc, role: "transcript" }]).status).toBe(
    "attention",
  );
});
it.each([
  "Resume: maximum 1 page, cover letter: maximum 2 pages.",
  "Resume maximum 1 page and cover letter maximum 2 pages.",
  "Resume: maximum 1 page; Cover letter: maximum 2 pages.",
])("keeps separate limits scoped to their documents: %s", (text) => {
  expect(suggestRules(text).map((r) => [r.kind, r.target, r.limit])).toEqual([
    ["pages", "resume", 1],
    ["pages", "cover-letter", 2],
  ]);
});
it("understands suffix word limits and shared limits without including unrelated files", () => {
  expect(
    suggestRules("Cover letter: 250 words or fewer.").map((r) => [
      r.kind,
      r.target,
      r.limit,
    ]),
  ).toEqual([["words", "cover-letter", 250]]);
  expect(
    suggestRules("Resume and cover letter: maximum 2 MB.").map((r) => r.target),
  ).toEqual(["resume", "cover-letter"]);
  expect(
    suggestRules("Submit a resume but do not include a transcript.").map(
      (r) => [r.kind, r.target],
    ),
  ).toEqual([
    ["required", "resume"],
    ["excluded", "transcript"],
  ]);
});
