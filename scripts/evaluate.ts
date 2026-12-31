import { consistency } from "../src/lib/consistency.ts";
import { writeFileSync } from "node:fs";
import {
  review,
  defaults,
  type Doc,
  type Expectations,
} from "../src/lib/review.ts";
const expected: Expectations = {
  ...defaults,
  name: "Alex Morgan",
  email: "alex@example.com",
};
const make = (text: string, patch: Partial<Doc> = {}): Doc => ({
  id: "a",
  name: "resume.pdf",
  role: "resume",
  size: 500,
  pages: [text],
  hash: "a",
  ...patch,
});
const clean = "Alex Morgan\nEmail: alex@example.com";
const cases: {
  name: string;
  docs: Doc[];
  expectedCodes: string[];
  expectations?: Expectations;
}[] = [
  { name: "Matching contact", docs: [make(clean)], expectedCodes: [] },
  {
    name: "Case differences",
    docs: [make("ALEX MORGAN\nEmail: ALEX@EXAMPLE.COM")],
    expectedCodes: [],
  },
  {
    name: "Extra whitespace",
    docs: [make("Alex   Morgan\nEmail: alex@example.com")],
    expectedCodes: [],
  },
  {
    name: "Header referee email",
    docs: [make(clean + "\nReference: professor@example.com")],
    expectedCodes: [],
  },
  {
    name: "Header recipient email",
    docs: [make(clean + "\nTo: recruiter@example.com")],
    expectedCodes: [],
  },
  {
    name: "Past employer on resume",
    docs: [make(clean + "\nExperience at Previous Company")],
    expectedCodes: [],
    expectations: { ...expected, organization: "New Company" },
  },
  {
    name: "Matching cover letter",
    docs: [make(clean + "\nNorthstar Labs", { role: "cover-letter" })],
    expectedCodes: [],
    expectations: { ...expected, required: [], organization: "Northstar Labs" },
  },
  {
    name: "Exact size boundary",
    docs: [make(clean, { size: 5 * 1024 * 1024 })],
    expectedCodes: [],
  },
  {
    name: "Wrong contact",
    docs: [make("Alex Morgan\nEmail: riya@example.com")],
    expectedCodes: ["email"],
  },
  {
    name: "Wrong person",
    docs: [make("Riya Patel\nEmail: riya@example.com")],
    expectedCodes: ["email", "name"],
  },
  {
    name: "Name substring",
    docs: [make("Alex Morganfield\nEmail: alex@example.com")],
    expectedCodes: ["name"],
  },
  {
    name: "Bracket placeholder",
    docs: [make(clean + "\nDear [Company Name]")],
    expectedCodes: ["placeholder"],
  },
  {
    name: "Template token",
    docs: [make(clean + "\n{{recipient}}")],
    expectedCodes: ["placeholder"],
  },
  {
    name: "TODO remainder",
    docs: [make(clean + "\nTODO")],
    expectedCodes: ["placeholder"],
  },
  {
    name: "Oversize file",
    docs: [make(clean, { size: 6 * 1024 * 1024 })],
    expectedCodes: ["size"],
  },
  {
    name: "Duplicate file bytes",
    docs: [make(clean), make(clean, { id: "b", name: "renamed.pdf" })],
    expectedCodes: ["duplicate"],
  },
  {
    name: "Unreadable file",
    docs: [make("", { error: "Unreadable file" })],
    expectedCodes: ["unreadable"],
  },
  { name: "Textless scan", docs: [make("")], expectedCodes: ["no-text"] },
  {
    name: "Missing transcript",
    docs: [make(clean)],
    expectedCodes: ["missing"],
    expectations: { ...expected, required: ["resume", "transcript"] },
  },
  {
    name: "Wrong cover target",
    docs: [make(clean + "\nOld Company", { role: "cover-letter" })],
    expectedCodes: ["organization"],
    expectations: { ...expected, required: [], organization: "Northstar Labs" },
  },
  {
    name: "Cross-file GPA mismatch",
    docs: [
      make(clean + "\nGPA: 3.85/4"),
      make(clean + "\nGPA: 3.79/4", {
        id: "b",
        hash: "b",
        name: "transcript.pdf",
        role: "transcript",
      }),
    ],
    expectedCodes: ["cross-gpa"],
  },
  {
    name: "Incompatible GPA scales are not converted",
    docs: [
      make(clean + "\nCGPA: 8.5/10"),
      make(clean + "\nGPA: 3.79/4", {
        id: "b",
        hash: "b",
        name: "transcript.pdf",
        role: "transcript",
      }),
    ],
    expectedCodes: [],
  },
  {
    name: "Labeled graduation mismatch",
    docs: [
      make(clean + "\nGraduation: May 2027"),
      make(clean + "\nGraduation: June 2027", {
        id: "b",
        hash: "b",
        name: "transcript.pdf",
        role: "transcript",
      }),
    ],
    expectedCodes: ["cross-graduation"],
  },
  {
    name: "Unlabeled dates remain unverified",
    docs: [
      make(clean + "\nMay 2027"),
      make(clean + "\nGraduation: June 2028", {
        id: "b",
        hash: "b",
        name: "transcript.pdf",
        role: "transcript",
      }),
    ],
    expectedCodes: [],
  },
  {
    name: "Dangling figure reference",
    docs: [
      make(clean + "\nAs shown in Figure 3, this is relevant.", {
        role: "other",
      }),
    ],
    expectations: { ...expected, required: [] },
    expectedCodes: ["dangling-reference"],
  },
  {
    name: "Caption resolves a reference",
    docs: [
      make(
        clean + "\nAs shown in Figure 3, this is relevant.\nFigure 3: Results",
        { role: "other" },
      ),
    ],
    expectations: { ...expected, required: [] },
    expectedCodes: [],
  },
  {
    name: "Two resumes contact mismatch without cover letter",
    docs: [
      make(clean + "\nPhone: 9876543210"),
      make("Alex Morgan\nEmail: alternate@example.com\nPhone: 9123456789", {
        id: "b",
        hash: "b",
        name: "resume-second.pdf",
      }),
    ],
    expectations: { ...expected, email: "" },
    expectedCodes: ["multiple-emails", "cross-email", "cross-phone"],
  },
  {
    name: "Two resumes matching contacts",
    docs: [
      make(clean + "\nPhone: 9876543210"),
      make(clean + "\nPhone: 9876543210", {
        id: "b",
        hash: "b",
        name: "resume-second.pdf",
      }),
    ],
    expectedCodes: [],
  },
];
// Reproduced bugs are part of the portable evaluation as well as unit tests.
cases.push(
  {
    name: "Todo app is legitimate resume content",
    docs: [make(clean + "\nBuilt a Todo app in React")],
    expectedCodes: [],
  },
  ...["[Hiring Manager]", "[Job Title]", "<Company Name>", "XXXX"].map(
    (token) => ({
      name: `Template token ${token}`,
      docs: [make(clean + "\n" + token)],
      expectedCodes: ["placeholder"],
    }),
  ),
  {
    name: "Surname-first comma record",
    docs: [make("RAO, Asha")],
    expectations: { ...defaults, name: "Asha Rao" },
    expectedCodes: [],
  },
  {
    name: "Unlabeled header phone mismatch",
    docs: [
      make(clean + "\n9876543210"),
      make(clean + "\n9123456789", { id: "b", hash: "b" }),
    ],
    expectedCodes: ["cross-phone"],
  },
  ...[
    ["CPI: 9.1", "CPI: 8.1"],
    ["Cumulative Grade Point Average: 8.10", "CGPA 9.10"],
  ].map(([a, b]) => ({
    name: `Cumulative grade labels ${a} / ${b}`,
    docs: [
      make(clean + "\n" + a),
      make(clean + "\n" + b, {
        id: "b",
        hash: "b",
        role: "transcript" as const,
      }),
    ],
    expectedCodes: ["cross-gpa"],
  })),
  {
    name: "Wrong-company praise despite target presence",
    docs: [
      make(
        clean +
          "\nI admire Microsoft's commitment to accessible technology. I am applying to Google.",
        { role: "cover-letter" },
      ),
    ],
    expectations: { ...expected, required: [], organization: "Google" },
    expectedCodes: ["recipient-leak"],
  },
);
cases.push(
  {
    name: "Joining intent in generic document despite target presence",
    docs: [
      make(clean + "\nI want to join Microsoft. I found this through Google.", {
        role: "other",
      }),
    ],
    expectations: { ...expected, required: [], organization: "Google" },
    expectedCodes: ["recipient-leak"],
  },
  {
    name: "Different labeled roll numbers across document types",
    docs: [
      make(clean + "\nRoll number: B23CS1003"),
      make(clean + "\nRoll No.: B23CS1004", {
        id: "b",
        hash: "b",
        role: "transcript",
      }),
    ],
    expectedCodes: ["cross-roll"],
  },
);
let tp = 0,
  fp = 0,
  fn = 0;
const rows = cases.map((c) => {
  const actual = new Set(
    [
      ...review(c.docs, c.expectations || expected),
      ...consistency(c.docs, c.expectations || expected).findings,
    ].map((f) => f.code),
  );
  const gold = new Set(c.expectedCodes);
  for (const code of actual) gold.has(code) ? tp++ : fp++;
  for (const code of gold) if (!actual.has(code)) fn++;
  return `| ${c.name} | ${[...gold].join(", ") || "None"} | ${[...actual].join(", ") || "None"} | ${[...actual].every((c) => gold.has(c)) && [...gold].every((c) => actual.has(c)) ? "Pass" : "Fail"} |`;
});
const report = `# Synthetic evaluation\n\nRun with npm run evaluate. This is a small, hand-authored regression set, not independent validation or a real user study. Fixtures cover supported rule outcomes; PDF parsing and UI are separately covered by browser tests. Counts are per distinct finding code per case.\n\nCases: ${cases.length}. Correct expected finding codes: ${tp}. Unexpected finding codes: ${fp}. Missed expected finding codes: ${fn}.\n\n| Case | Expected codes | Actual codes | Outcome |\n|---|---|---|---|\n${rows.join("\n")}\n`;
writeFileSync("docs/EVALUATION.md", report);
console.log(
  `Synthetic evaluation: ${cases.length} cases; ${fp} unexpected flags; ${fn} missed flags.`,
);
if (fp || fn) process.exitCode = 1;
