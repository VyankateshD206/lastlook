import { it, expect } from "vitest";
import { consistency } from "../src/lib/consistency";
import { defaults, reportText, type Doc } from "../src/lib/review";
import { preflight } from "../src/lib/preflight";
const doc = (id: string, role: Doc["role"], text: string): Doc => ({
  id,
  role,
  name: `${id}.txt`,
  size: 100,
  pages: [text],
  hash: id,
});
const codes = (docs: Doc[]) =>
  consistency(docs, defaults).findings.map((f) => f.code);
it("checks explicit joining intent in a generic file even when the target also appears", () => {
  const result = consistency(
    [
      doc(
        "letter",
        "other",
        "I want to join Microsoft. I found this through Google.",
      ),
    ],
    { ...defaults, organization: "Google" },
  );
  expect(result.findings.map((f) => f.code)).toEqual(["recipient-leak"]);
  expect(result.findings[0].quote).toContain("I want to join Microsoft");
});
it("compares explicit roll numbers across arbitrary document types with both excerpts", () => {
  const result = consistency(
    [
      doc("a", "other", "Roll number: B23CS1003"),
      doc("b", "transcript", "Roll No.: B23CS1004"),
    ],
    defaults,
  );
  expect(result.findings.map((f) => f.code)).toEqual(["cross-roll"]);
  expect(result.findings[0].quote).toContain("B23CS1003");
  expect(result.findings[0].related?.[0].quote).toContain("B23CS1004");
  expect(
    codes([
      doc("a", "resume", "Roll number: B23CS1003"),
      doc("b", "transcript", "Student ID: b23cs1003"),
    ]),
  ).toEqual([]);
  expect(
    codes([
      doc("a", "other", "Roll number: A123\nRoll number: B456"),
      doc("b", "other", "Roll number: C789"),
    ]),
  ).toEqual([]);
});
it.each([
  ["CPI: 9.1", "CPI: 8.1"],
  ["Cumulative Grade Point Average: 8.10", "CGPA 9.10"],
  ["CPI: 9.1/10", "CGPA: 8.1/10"],
])("compares supported cumulative grade labels: %s / %s", (a, b) => {
  const result = consistency(
    [doc("a", "resume", a), doc("b", "transcript", b)],
    defaults,
  );
  expect(result.findings.map((f) => f.code)).toEqual(["cross-gpa"]);
  expect(result.findings[0].quote).toContain(a);
  expect(result.findings[0].related?.[0].quote).toContain(b);
});
it("compares unlabeled applicant-header phones across two resumes and a letter", () => {
  expect(
    codes([
      doc(
        "a",
        "resume",
        "Asha Rao\nasha@example.com | +91 98765 43210\nProjects\nTodo app",
      ),
      doc(
        "b",
        "resume",
        "Asha Rao\nasha@example.com | 91234 56789\nProjects\nTodo app",
      ),
    ]),
  ).toEqual(["cross-phone"]);
  expect(
    codes([
      doc("a", "resume", "Asha Rao\n(212) 555-0123"),
      doc("b", "cover-letter", "Asha Rao\n212-555-0199\nDear Hiring Manager,"),
    ]),
  ).toEqual(["cross-phone"]);
});
it("does not infer phone numbers from identifiers, dates, references or body text", () => {
  for (const text of [
    "Roll number: 9876543210",
    "Student ID: 9876543210",
    "2026-12-31",
    "References\nProfessor Rao\n9876543210",
    "Education\nWorked on 9876543210 records",
    "To: 9876543210",
  ])
    expect(
      codes([doc("a", "resume", text), doc("b", "resume", "9123456789")]),
    ).toEqual([]);
  expect(
    codes([
      doc("a", "resume", "9876543210 | 9123456789"),
      doc("b", "resume", "9988776655"),
    ]),
  ).toEqual([]);
});
it.each([
  "I admire Microsoft’s commitment to accessible technology. Google.",
  "Microsoft's mission inspires my application. I am excited by Microsoft's culture. Google.",
  "I have long admired Microsoft. Google.",
  "I am inspired by Microsoft's innovation. Google.",
])(
  "flags praise for another company even if the target appears: %s",
  (text) => {
    const result = consistency([doc("letter", "cover-letter", text)], {
      ...defaults,
      organization: "Google",
    });
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].code).toBe("recipient-leak");
    expect(result.findings[0].quote).toContain("Microsoft");
  },
);
it("does not flag ordinary tools, historical employers or correct-target praise", () => {
  const result = consistency(
    [
      doc(
        "letter",
        "cover-letter",
        "I admire Google's mission. I used Microsoft Excel and Microsoft's products in my previous role at Microsoft. Previously, I wanted to join Microsoft. I am applying to Google.",
      ),
    ],
    { ...defaults, organization: "Google" },
  );
  expect(result.findings).toEqual([]);
});
it("compares two résumés once per pair and preserves evidence for all supported fields", () => {
  const docs = [
    doc(
      "a",
      "resume",
      "Email: alex@example.com\nPhone: 9876543210\nGPA: 3.85/4\nGraduation: May 2027",
    ),
    doc(
      "b",
      "resume",
      "Email: other@example.com\nPhone: 9123456789\nGPA: 3.79/4\nGraduation: June 2027",
    ),
  ];
  const result = consistency(docs, defaults);
  expect(result.findings.map((f) => f.code)).toEqual([
    "cross-gpa",
    "cross-graduation",
    "cross-email",
    "cross-phone",
  ]);
  expect(
    result.findings.every(
      (f) => f.docId === "a" && f.related?.[0].docId === "b",
    ),
  ).toBe(true);
  expect(preflight(docs, defaults, []).coverage.join(" ")).not.toContain(
    "needs two readable résumés",
  );
  expect(consistency([...docs].reverse(), defaults).findings).toHaveLength(4);
});
it("checks every distinct résumé pair without duplicates and reports matching contacts", () => {
  const docs = ["a", "b", "c"].map((id) =>
    doc(id, "resume", "Email: alex@example.com\nPhone: 9876543210"),
  );
  const result = consistency(docs, defaults);
  expect(result.findings).toEqual([]);
  expect(result.passed).toHaveLength(6);
  docs[1].pages = [
    "Email: first@example.com\nEmail: second@example.com\nPhone: 9876543210",
  ];
  expect(consistency(docs, defaults).findings).toEqual([]);
  expect(consistency(docs, defaults).coverage.join(" ")).toContain(
    "unambiguous",
  );
});
it("compares GPA and labeled graduation dates with evidence from both files", () => {
  const docs = [
    doc("resume", "resume", "GPA: 3.85/4.0\nExpected graduation: May 2027"),
    doc(
      "transcript",
      "transcript",
      "Cumulative GPA: 3.79/4\nGraduation: June 2027",
    ),
  ];
  const result = consistency(docs, defaults);
  expect(result.findings.map((f) => f.code)).toEqual([
    "cross-gpa",
    "cross-graduation",
  ]);
  expect(result.findings[0].related?.[0].quote).toContain("3.79");
  const report = preflight(docs, { ...defaults, required: [] }, []);
  expect(reportText(docs, defaults, report.findings, [])).toContain(
    "Compared with: transcript.txt",
  );
});
it("accepts equivalent GPA formatting and compares a year-only date at year precision", () => {
  const result = consistency(
    [
      doc("a", "resume", "3.85 GPA\nGraduation: May 2027"),
      doc("b", "transcript", "GPA: 3.850\nGraduation: 2027"),
    ],
    defaults,
  );
  expect(result.findings).toEqual([]);
  expect(result.passed).toHaveLength(2);
  expect(result.passed[1]).toContain("year only");
});
it("skips incompatible GPA scales and ambiguous programs instead of guessing", () => {
  expect(
    codes([
      doc("a", "resume", "CGPA: 8.5/10"),
      doc("b", "transcript", "GPA: 3.79/4"),
    ]),
  ).toEqual([]);
  expect(
    codes([
      doc("a", "resume", "GPA: 3.8\nGPA: 3.6"),
      doc("b", "transcript", "GPA: 3.79"),
    ]),
  ).toEqual([]);
  expect(
    codes([
      doc("a", "resume", "Semester GPA: 3.2\nMay 2027"),
      doc("b", "transcript", "GPA: 3.79\nGraduation: June 2028"),
    ]),
  ).toEqual([]);
});
it("compares contact fields without confusing referees or phone formatting", () => {
  const docs = [
    doc(
      "a",
      "resume",
      "Alex Morgan\nEmail: alex@example.com\nPhone: +91 98765 43210\nReference: referee@example.com",
    ),
    doc(
      "b",
      "cover-letter",
      "Email: other@example.com\nPhone: 9876543210\nTo: recruiter@example.com",
    ),
  ];
  expect(codes(docs)).toEqual(["cross-email"]);
  docs[1].pages = ["Email: alex@example.com\nPhone: 9123456789"];
  expect(codes(docs)).toEqual(["cross-phone"]);
});
it("flags explicit recipient leakage even when the correct target also appears", () => {
  const result = consistency(
    [
      doc(
        "a",
        "cover-letter",
        "To: Old University\nI am applying to New University.\nExperience at Previous Labs.",
      ),
    ],
    { ...defaults, organization: "New University" },
  );
  expect(result.findings.map((f) => f.code)).toEqual(["recipient-leak"]);
  expect(result.findings[0].quote).toContain("Old University");
  expect(
    consistency(
      [
        doc(
          "a",
          "cover-letter",
          "I am applying for the internship at Old Labs.\nI previously worked for Prior Labs.",
        ),
      ],
      { ...defaults, organization: "New Labs" },
    ).findings,
  ).toHaveLength(1);
});
it("checks figure references within a document and preserves uncertainty for image captions", () => {
  const result = consistency(
    [
      doc(
        "a",
        "other",
        "As shown in Figure 3, the current rises. See Appendix B.\nFigure 2: Setup\nAppendix B: Calculations",
      ),
      doc("b", "other", "Figure 3: Different report"),
    ],
    defaults,
  );
  expect(result.findings).toHaveLength(1);
  expect(result.findings[0].title).toContain("Figure 3");
  expect(result.findings[0].detail).toContain("Image-only captions");
});
it("does not equate different country codes or treat recipient emails as organizations", () => {
  expect(
    codes([
      doc("a", "resume", "Phone: +91 9876543210"),
      doc("b", "cover-letter", "Phone: +1 9876543210"),
    ]),
  ).toEqual(["cross-phone"]);
  expect(
    consistency(
      [doc("a", "cover-letter", "To: recruiter@example.com\nNew University")],
      { ...defaults, organization: "New University" },
    ).findings,
  ).toEqual([]);
  expect(
    codes([
      doc("a", "resume", "GPA: 3.8/10"),
      doc("b", "transcript", "GPA: 3.79"),
    ]),
  ).toEqual([]);
});
it("includes unapplied and manual requirements in the unified report without treating them as passes", () => {
  const result = preflight([doc("a", "resume", "Alex Morgan")], defaults, [
    {
      id: "r",
      kind: "manual",
      target: "all",
      source: "Check signature",
      limit: 0,
      confirmed: false,
      done: false,
    },
  ]);
  expect(result.findings.some((f) => f.code === "requirement")).toBe(true);
  expect(result.passed.some((p) => p.includes("signature"))).toBe(false);
});
it("bounds report output and explicitly marks omitted findings", () => {
  const file = doc("a", "resume", "");
  file.pages = Array.from({ length: 30 }, () => "[Company Name] ".repeat(12));
  const result = preflight([file], defaults, []);
  expect(result.findings).toHaveLength(251);
  expect(result.findings.at(-1)?.code).toBe("report-limit");
  expect(result.coverage.join(" ")).toContain("does not include every");
});
