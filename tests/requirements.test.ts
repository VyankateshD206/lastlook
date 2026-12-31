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
