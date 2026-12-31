import { describe, it, expect } from "vitest";
import { review, defaults, reportText, type Doc } from "../src/lib/review";
const doc = (text: string, overrides: Partial<Doc> = {}): Doc => ({
  id: "a",
  name: "resume.pdf",
  role: "resume",
  size: 1200,
  pages: [text],
  hash: "one",
  ...overrides,
});
const expected = {
  ...defaults,
  name: "Alex Morgan",
  email: "alex@example.com",
};
describe("document preflight", () => {
  it.each([
    "Built a Todo app in React",
    "Built a TODO app in React",
    "Built a todo list",
    "Built a To-do app in React",
  ])("does not flag a CS project: %s", (text) => {
    expect(
      review([doc(text)], defaults).some((f) => f.code === "placeholder"),
    ).toBe(false);
  });
  it.each([
    "[Hiring Manager]",
    "[Job Title]",
    "<Company Name>",
    "XXXX",
    "TODO: replace this paragraph",
  ])("flags an unfinished token with evidence: %s", (text) => {
    const finding = review([doc(text)], defaults).find(
      (f) => f.code === "placeholder",
    );
    expect(finding?.severity).toBe("attention");
    expect(finding?.quote).toContain(text);
  });
  it("accepts surname-first names without accepting scattered tokens or partial surnames", () => {
    const e = { ...defaults, name: "Asha Rao" };
    expect(review([doc("RAO, Asha")], e)).toEqual([]);
    for (const text of [
      "RAO, Ashanti",
      "RAO, Asha Kumar",
      "Asha worked with Rao",
      "Asha Raofield",
    ])
      expect(review([doc(text)], e).some((f) => f.code === "name")).toBe(true);
  });
  it("accepts a matching document without findings", () =>
    expect(
      review([doc("Alex Morgan\nEmail: alex@example.com")], expected),
    ).toEqual([]));
  it("finds the wrong person despite the correct filename", () =>
    expect(
      review([doc("Riya Patel\nEmail: riya@example.com")], expected).map(
        (x) => x.code,
      ),
    ).toEqual(["email", "name"]));
  it("does not match a name inside a longer name", () =>
    expect(
      review([doc("Alex Morganfield")], expected).some(
        (x) => x.code === "name",
      ),
    ).toBe(true));
  it("normalizes case, whitespace and punctuation", () =>
    expect(
      review([doc("ALEX   MORGAN\nEmail: ALEX@example.com")], expected),
    ).toEqual([]));
  it("retains page and quote evidence for placeholders", () => {
    const f = review(
      [
        doc("Alex Morgan", {
          pages: ["Alex Morgan", "Dear [Company Name], thank you."],
        }),
      ],
      expected,
    ).find((x) => x.code === "placeholder");
    expect(f?.page).toBe(2);
    expect(f?.quote).toContain("[Company Name]");
  });
  it("does not label a reference email as an incorrect applicant contact", () =>
    expect(
      review(
        [
          doc(
            "Alex Morgan\nEmail: alex@example.com\n" +
              "Experience ".repeat(40) +
              "\nReference: referee@example.com",
          ),
        ],
        expected,
      ),
    ).toEqual([]));
  it("limits organization expectations to cover letters", () => {
    const e = { ...expected, organization: "Acme" };
    expect(review([doc("Alex Morgan")], e)).toEqual([]);
    expect(
      review([doc("Alex Morgan", { role: "cover-letter" })], {
        ...e,
        required: [],
      })[0].code,
    ).toBe("organization");
  });
  it("makes an unreadable file blocking, not clean", () =>
    expect(review([doc("", { error: "Encrypted" })], expected)[0].code).toBe(
      "unreadable",
    ));
  it("reports scans and partially unreadable PDFs", () => {
    expect(review([doc("")], expected)[0].code).toBe("no-text");
    expect(
      review([doc("Alex Morgan", { pages: ["Alex Morgan", ""] })], expected)[0]
        .code,
    ).toBe("page-no-text");
  });
  it("checks missing roles, duplicate contents and exact size limits", () => {
    const files = [
      doc("Alex Morgan"),
      doc("Alex Morgan", {
        id: "b",
        name: "renamed.pdf",
        size: 6 * 1024 * 1024,
      }),
    ];
    const codes = review(files, {
      ...expected,
      required: ["resume", "transcript"],
    }).map((x) => x.code);
    expect(codes).toEqual(["missing", "size", "duplicate"]);
  });
  it("keeps acknowledged findings in an exported report", () => {
    const files = [doc("Alex Morgan TODO")];
    const findings = review(files, expected);
    expect(reportText(files, expected, findings, [findings[0].id])).toContain(
      "[Acknowledged]",
    );
    expect(reportText(files, expected, findings, [])).toContain("TODO");
  });
});
