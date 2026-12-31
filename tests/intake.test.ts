import { expect, it } from "vitest";
import { detectRole } from "../src/lib/document-type";
import { resumeDetails } from "../src/lib/applicant";
import type { Doc } from "../src/lib/review";
const resume = (text: string, id = "a"): Doc => ({
  id,
  name: "document.pdf",
  size: 100,
  hash: id,
  role: "resume",
  pages: [text],
});
it("detects contents in generic or misleading filenames and leaves unknown documents editable", () => {
  expect(
    detectRole("document.pdf", [
      "Asha Rao\nEducation\nIIT Jodhpur\nProjects\nTodo app",
    ]),
  ).toBe("resume");
  expect(
    detectRole("resume.pdf", [
      "Dear Hiring Manager,\nI am applying to Google.\nSincerely, Asha",
    ]),
  ).toBe("cover-letter");
  expect(
    detectRole("document.pdf", ["CPI: 9.1\nCourse code\nCredits earned: 20"]),
  ).toBe("transcript");
  expect(detectRole("document.pdf", ["My laboratory measurements"])).toBe(
    "other",
  );
  expect(detectRole("Asha_CV.pdf")).toBe("resume");
});
it("suggests an adjacent resume name and email and reorders a comma name", () => {
  expect(
    resumeDetails([
      resume(
        "RAO, Asha\nasha@example.com | 9876543210\nEducation\nIIT Jodhpur",
      ),
    ]),
  ).toEqual({ name: "Asha RAO", email: "asha@example.com" });
});
it("does not guess between different applicant details or reference-only emails", () => {
  expect(
    resumeDetails([
      resume("Asha Rao\nasha@example.com"),
      resume("Alex Morgan\nalex@example.com", "b"),
    ]),
  ).toEqual({ name: "", email: "" });
  expect(
    resumeDetails([
      resume(
        "Software Engineer\nReferences\nProfessor Rao\nreferee@example.com",
      ),
    ]),
  ).toEqual({ name: "", email: "" });
});
