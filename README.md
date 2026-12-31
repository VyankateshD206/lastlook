# LastLook

A little certainty before you submit. LastLook checks document packs for mismatched personal details, unfinished placeholders, missing required documents, duplicate contents and upload-size limits. It compares labeled GPA, graduation dates and contact details across files, inspects embedded properties and Word revisions, and shows source text for every content finding and lets you acknowledge findings without removing them from the report.

## Run

Requires Node.js 24+ and npm. From this directory:

```sh
npm ci
npm run dev
```

Open the printed local URL. No API keys, accounts or database are needed.

```sh
npm test                  # deterministic review rules
npm run build             # TypeScript and production assets
npm run preview           # production preview
npm run test:browser       # server must be running on 127.0.0.1:5173
```

Playwright needs its matching Chromium installation (`npx playwright install chromium` if it is not already installed). Browser tests exercise real PDF/DOCX parsing, wrong identity, placeholders, corrupt and textless files, report download, acknowledgements, stale-result invalidation, corrected files, keyboard dialogs, mobile overflow, accessibility and outbound-request detection.

## Use

1. Optionally choose an Internship / Job, Course Assignment / Lab Report, or Scholarship & Financial Aid preset. These are editable starting points, not program-specific requirements or eligibility checks. Add up to 10 PDF, DOCX or UTF-8 TXT files, each at most 20 MB. PDFs support up to 40 pages. Confirm each file's document type.
2. Optionally enter your expected full name, contact email and target organization, then select required document types and a file-size limit.
3. Review and apply the application checklist above the single **Review my documents** action. The unified **Pre-flight report** includes blockers, warnings and an explicit list of passed checks and coverage gaps. Run the review. Open a finding to inspect its source, correct the original file, remove the old copy and add the corrected copy.
4. Rerun after any changes. Inputs changing clears old results and acknowledgements.
5. Export a text or JSON report, or a submission ZIP with renamed document copies and a checklist. Reports include expectations, findings and acknowledgements and may contain personal information.

**Try an example** loads three actual, synthetic PDFs: a résumé, a cover letter with a placeholder, and a transcript containing someone else's details. Deliberate GPA, graduation-date and phone discrepancies show both sides of cross-file findings. **Load corrected example** replaces them with corrected documents. Both sets use exactly the same parser and checks as uploaded files. `npm run samples` regenerates the PDFs.

## Coverage and limits

- Name matching uses normalized complete phrases; initials and different name ordering may need review.
- Email checks target labeled contact fields and the first 300 characters of a résumé, not every referee or recipient address. This is intentionally limited coverage, not proof all email fields are correct.
- Organization presence is checked only in files marked as cover letters.
- DOCX is a reflowable document and is shown as a single text section, not physical page numbers.
- Scanned PDF pages can be read with local English or English + Hindi OCR. OCR text must be reviewed before use. Encrypted or unreadable PDFs and pages where recognition finds no text remain unchecked.
- A finding means something deserves review, not that the document is false. Signatures, grades, authenticity, eligibility, live links and application acceptance are not verified.
- An acknowledged finding remains in exported reports. A pack with unreadable content remains explicitly incomplete.

## Privacy

Original files, extracted text and expectations are processed in the browser and kept only in tab memory. There is no backend, analytics, cloud AI or upload endpoint. Fonts and PDF workers are served with the application. Samples are fetched from the same origin only when selected. Refresh, close the tab or start a new review to clear the workspace. Downloads and browser extensions remain outside the app's control.

## Architecture

- `src/lib/document-client.ts` / `document.worker.ts`: isolated local jobs for extraction, pre-flight rules and ZIP assembly. Each job has a timeout and terminates its worker when done. Job messages are namespaced separately from PDF.js messages.
- `src/lib/parse-core.ts`: PDF.js, Mammoth and JSZip parsing with binary header checks, SHA-256 exact-duplicate fingerprints, PDF/Word properties, revision and annotation inspection. Limits: 20 MB/file, 40 PDF pages, 50 MB expanded DOCX.
- `src/lib/consistency.ts` / `preflight.ts`: evidence-backed cross-file comparisons and unified checklist results.
- `src/lib/bundle.ts`: optional property cleanup and ZIP creation in the local worker. PDF viewing/page rasterization stays on the UI thread; OCR recognition uses Tesseract’s local worker. Memory and device constraints still apply; workers do not make processing unlimited.
- `src/lib/review.ts`: deterministic rules, evidence locations and text-report export.
- `src/App.tsx`: review state, input invalidation, accessible Radix dialogs, filtering and report downloads.
- `scripts/generate-samples.mjs`: reproducible synthetic PDF assets using pdf-lib.
- `tests/`: unit and browser workflows.

## Credits and AI disclosure

AI coding assistance was used for planning, implementation, documentation and testing. Document checks are deterministic; local Tesseract models recognize scanned text. Review the code and limits before presenting the project and disclose AI assistance in the submission. Open-source packages are credited in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); their notices are distributed with the build. `node scripts/licenses.mjs` regenerates the runtime dependency notice bundle.

The repository contains its own Git history on `codex/lastlook`. The parent workspace Git metadata is read-only, so this project is an independent checkout in the `lastlook` subdirectory.

## Demo outline

Start with “College/University division.” Explain the wrong-attachment problem, load the example PDFs, run review, inspect a source, acknowledge a finding, export the report, load corrected files and rerun. Explain local parsing and evidence-backed rules, and disclose the use of AI coding assistance. Do not describe synthetic examples as real user outcomes.

If a local reader fails to load, keep `npm run dev -- --port 5173` running and reload the browser. Vite bundles the local worker and document libraries with the app. If a worker cannot load or times out, the file remains explicitly unchecked. Files are not retained after a reload; add them again.

## Application requirements checklist

Paste the actual application brief into the checklist panel. Supported explicit wording suggests required document types and maximum word, PDF page and MB/KB size limits. Review the compact suggestions and click **Apply checklist** once. Expand **Edit or view source** only when a rule needs changes; edits require applying the checklist again. Manual items use **Mark complete** and **Undo completion** buttons. Unrecognized lines remain manual items. A passed manual item is your confirmation, not an automated verification. Physical page limits are checked only for PDFs; unreadable text remains unchecked. Rules reevaluate when files change and can be exported with their original instructions and status.

`npm run evaluate` runs 28 hand-authored synthetic regression cases and writes `docs/EVALUATION.md`. This is a reproducible baseline, not measured student impact or independent accuracy validation. The GitHub workflow runs unit tests, evaluation, production build and browser/accessibility tests on pushes and pull requests.


## On-device OCR

Choose **Read scanned text** under a PDF. Select up to 10 pages per run (for example `1,3-5`) and choose English or English + Hindi. Sparse/textless pages are suggested by default; you can change the page selection. OCR renders PDF pages to bounded images and recognizes them with a local Tesseract worker. Progress and cancellation are available.

Compare each image with its editable extraction, then click **Use reviewed text**. Until then, all existing checks continue to use the original extraction. Applying OCR replaces only the selected text pages, preserves native text on other pages, invalidates old reports and manual completions, and records OCR provenance. It does not rewrite the PDF. Empty recognition stays unchecked. Engine confidence only triggers a review warning; it is not a verified accuracy score. Printed scans work best; handwriting, poor images and complex layouts can fail.

The worker, WebAssembly cores and traineddata are served from this app. `npm run prepare:ocr` copies installed runtime assets into ignored `public/ocr/`; dev/build run it automatically. No document is uploaded and no third-party OCR endpoint is contacted. Language data is not saved by Tesseract in IndexedDB; ordinary browser caching of engine assets is possible. Original files and page previews remain in tab memory. English/Hindi packs come from the `@tesseract.js-data` packages and notices are bundled in `public/licenses`.

## Visual PDF evidence

Open a PDF finding to see the original page with page navigation and 75–200% zoom. A uniquely matched excerpt highlights the text lines containing it and scrolls into view. These are approximate line boundaries, not exact character selection. Repeated or missing excerpts receive no highlight. You can hide highlights and expand the extracted text for the current page.

Pages whose text was replaced by reviewed OCR show the original scan alongside the reviewed text, without assigning image coordinates to edited words. Rendering stays in the browser using the original file retained in tab memory; PDFs are not uploaded or modified. DOCX and TXT evidence continues to use extracted text.

## Cross-document consistency and hygiene

The engine compares a résumé to a transcript for explicitly labeled GPA/CGPA and graduation/completion dates, and a résumé to a cover letter for applicant contact email and phone. Two uploaded résumés are compared for all four fields as well; each unordered file pair is checked once. Both files must be assigned the Résumé / CV document type. It requires one unambiguous value in each file, skips incompatible GPA scales, ignores unlabeled dates and limits a year-only date comparison to the year. Different degrees, reporting periods and alternative contacts can explain a warning. Findings show both file excerpts with links to original PDF evidence. A matching value is a passed comparison, not verification against a registrar.

Cover-letter leakage checks explicit recipient lines and application-at/to/with phrases against the target organization; historical employers are not treated as recipients. These checks do not recognize all aliases or every organization mention. Other-document figure/appendix checks look for reference phrases and matching line-start captions/headings in the same extracted document. Image captions, complex layouts and separate attachments remain manual review.

DOCX inspection reads Word comments, insertion/deletion/move revision elements, property XML and hyperlink relationships. PDF inspection reads document Info/XMP and link annotations. Property alerts ask you to review values; ordinary metadata can be intentional. Filename checks flag version/draft/duplicate markers. URL checks identify template/example destinations and malformed targets; a printed PDF URL without a matching annotation is a review warning. No link is visited or probed, and online availability is not checked. Image-only warnings were already supported and remain blocking for unreadable contents until reviewed OCR is applied.

## Submission bundle

After review, expand **Export a submission bundle**. Preview safe filenames such as `Alex_Morgan_Resume.pdf`; repeated document roles receive numeric suffixes. A blank name uses `Applicant`. The ZIP includes renamed copies, the original pre-flight text report, checklist JSON and a per-file manifest. Original uploads stay in memory unchanged.

Property cleanup is optional and off by default. It removes PDF document Info and catalog XMP objects, clears DOCX core/custom properties, and removes Template/Company/Manager app properties. It does not remove comments, accept revisions, strip annotations/attachments, redact visible content, or rewrite a scan with OCR corrections. Rewriting a PDF can invalidate digital signatures; signed files should use original copies. A cleanup failure retains original bytes and records the failure in the manifest. Reports describe uploaded originals; re-upload exported copies for a new review.

Scholarship/financial-aid mode is a local readiness checklist only. It has no GradBuddy integration, financial eligibility assessment or financial advice.

The UI report is capped at 250 findings plus an explicit limit warning; rerun after corrections to expose additional issues. Up to 500 hyperlink targets per file are inspected, with a warning when this bound is reached. Repeated field candidates are bounded and treated as ambiguous rather than producing a guessed comparison. Report excerpts and details are length-bounded for display. These limits, along with file/page/expansion bounds, protect responsiveness rather than claiming unlimited processing.

## Dark and light themes

Dark mode is the first-visit default, even when the OS prefers light. Use the header theme button to switch to light or back to dark. Only `lastlook-theme` is stored in localStorage; changing themes preserves the current documents and results, syncs to other open tabs, and survives reload. If storage is blocked, the switch still works for the current page and a reload defaults to dark. Theme initialization runs before the app stylesheet to avoid a mismatched first paint.

Semantic tokens cover workspace surfaces, inputs, native selects, focus rings, reports, requirement editors, portal dialogs, OCR controls and PDF toolbars. Original PDF pages and scan images retain their source appearance; they are not inverted. Playwright runs every browser workflow in both themes, including real OCR, ZIP export, mobile layout and accessibility checks. Theme polish follows [unslop by Damir Sokolovsky (@heydamir)](https://heydamir.design/unslop), CC BY 4.0, while preserving LastLook’s existing identity. The local 21st checker is used for UI review; registry search requires a separate sign-in.
