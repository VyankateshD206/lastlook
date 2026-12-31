import type { Role } from "./review";
export const presets: {
  id: string;
  label: string;
  required: Role[];
  instructions: string;
}[] = [
  {
    id: "job",
    label: "Internship / Job Application",
    required: ["resume", "cover-letter"],
    instructions:
      "Submit a resume and cover letter.\nVerify the recipient and role against the actual application.",
  },
  {
    id: "course",
    label: "Course Assignment / Lab Report",
    required: ["other"],
    instructions:
      "Confirm your course code, assignment title and student ID.\nVerify that every referenced figure, appendix and required attachment is included.",
  },
  {
    id: "scholarship",
    label: "Scholarship & Financial Aid",
    required: ["transcript", "other"],
    instructions:
      "Submit a transcript.\nConfirm the personal statement and any requested financial documents are attached as Other document.\nCheck the actual program deadline, consent and signature requirements.\nReview the program's eligibility and financial information manually.",
  },
];
