# Synthetic evaluation

Run with npm run evaluate. This is a small, hand-authored regression set, not independent validation or a real user study. Fixtures cover supported rule outcomes; PDF parsing and UI are separately covered by browser tests. Counts are per distinct finding code per case.

Cases: 28. Correct expected finding codes: 19. Unexpected finding codes: 0. Missed expected finding codes: 0.

| Case | Expected codes | Actual codes | Outcome |
|---|---|---|---|
| Matching contact | None | None | Pass |
| Case differences | None | None | Pass |
| Extra whitespace | None | None | Pass |
| Header referee email | None | None | Pass |
| Header recipient email | None | None | Pass |
| Past employer on resume | None | None | Pass |
| Matching cover letter | None | None | Pass |
| Exact size boundary | None | None | Pass |
| Wrong contact | email | email | Pass |
| Wrong person | email, name | email, name | Pass |
| Name substring | name | name | Pass |
| Bracket placeholder | placeholder | placeholder | Pass |
| Template token | placeholder | placeholder | Pass |
| TODO remainder | placeholder | placeholder | Pass |
| Oversize file | size | size | Pass |
| Duplicate file bytes | duplicate | duplicate | Pass |
| Unreadable file | unreadable | unreadable | Pass |
| Textless scan | no-text | no-text | Pass |
| Missing transcript | missing | missing | Pass |
| Wrong cover target | organization | organization | Pass |
| Cross-file GPA mismatch | cross-gpa | cross-gpa | Pass |
| Incompatible GPA scales are not converted | None | None | Pass |
| Labeled graduation mismatch | cross-graduation | cross-graduation | Pass |
| Unlabeled dates remain unverified | None | None | Pass |
| Dangling figure reference | dangling-reference | dangling-reference | Pass |
| Caption resolves a reference | None | None | Pass |
| Two resumes contact mismatch without cover letter | multiple-emails, cross-email, cross-phone | multiple-emails, cross-email, cross-phone | Pass |
| Two resumes matching contacts | None | None | Pass |
