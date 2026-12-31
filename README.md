# LastLook

A little certainty before you submit. LastLook checks document packs for mismatched personal details, unfinished placeholders, missing required documents, duplicate contents and upload-size limits. It shows source text for every content finding and lets you acknowledge findings without removing them from the report.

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
npm run test:browser       # dev server must be running on 127.0.0.1:5173
```

Playwright needs its matching Chromium installation (`npx playwright install chromium` if it is not already installed). Browser tests exercise real PDF/DOCX parsing, wrong identity, placeholders, corrupt and textless files, report download, acknowledgements, stale-result invalidation, corrected files, keyboard dialogs, mobile overflow, accessibility and outbound-request detection.

## Use

1. Add up to 10 PDF, DOCX or UTF-8 TXT files, each at most 20 MB. PDFs support up to 40 pages. Confirm each file's document type.
2. Optionally enter your expected full name, contact email and target organization, then select required document types and a file-size limit.
3. Run the review. Open a finding to inspect its source, correct the original file, remove the old copy and add the corrected copy.
4. Rerun after any changes. Inputs changing clears old results and acknowledgements.
5. Export a text or JSON report. Reports include expectations, findings and acknowledgements and may contain personal information.

**Try an example** loads three actual, synthetic PDFs: a résumé, a cover letter with a placeholder, and a transcript containing someone else's details. **Load corrected example** replaces them with corrected documents. Both sets use exactly the same parser and checks as uploaded files. `npm run samples` regenerates the PDFs.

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

- `src/lib/parse.ts`: bounded local parsing via PDF.js, Mammoth and JSZip, binary header checks and SHA-256 exact-duplicate fingerprints.
- `src/lib/review.ts`: deterministic rules, evidence locations and text-report export.
- `src/App.tsx`: review state, input invalidation, accessible Radix dialogs, filtering and report downloads.
- `scripts/generate-samples.mjs`: reproducible synthetic PDF assets using pdf-lib.
- `tests/`: unit and browser workflows.

## Credits and AI disclosure

AI coding assistance was used for planning, implementation, documentation and testing. Document checks are deterministic; local Tesseract models recognize scanned text. Review the code and limits before presenting the project and disclose AI assistance in the submission. Open-source packages are credited in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); their notices are distributed with the build. `node scripts/licenses.mjs` regenerates the runtime dependency notice bundle.

The repository contains its own Git history on `codex/lastlook`. The parent workspace Git metadata is read-only, so this project is an independent checkout in the `lastlook` subdirectory.

## Demo outline

Start with “College/University division.” Explain the wrong-attachment problem, load the example PDFs, run review, inspect a source, acknowledge a finding, export the report, load corrected files and rerun. Explain local parsing and evidence-backed rules, and disclose the use of AI coding assistance. Do not describe synthetic examples as real user outcomes.

## Source similarity and AI-assisted writing review

Paste a reference passage in **Source similarity & writing review** to compare it with the readable text in your uploaded documents. The comparison finds exact normalized matches of at least eight words and shows document and source passages. The percentage is the fraction of extracted document words covered by matching windows, counted once; it is not a plagiarism or originality score. Matching quotations and citations are not excluded. No web search, private corpus or paraphrase detection is performed. A separate JSON export records this scope and the findings.

Writing review flags explicit phrases such as “As an AI language model” with context. It does not estimate AI authorship, and no absence of signals establishes human authorship. For résumé bullets and short or unconventional writing, authorship inference is especially unreliable. References and results stay in tab memory and reset when documents are changed.

If a local reader fails to load, keep `npm run dev -- --port 5173` running and reload the browser. Vite prebundles the document libraries and PDF.js is loaded with the app rather than through a deferred reader import. Files are not retained after a reload; add them again.

## Application requirements checklist

Paste the actual application brief into the checklist panel. Supported explicit wording suggests required document types and maximum word, PDF page and MB/KB size limits. Review the compact suggestions and click **Apply checklist** once. Expand **Edit or view source** only when a rule needs changes; edits require applying the checklist again. Manual items use **Mark complete** and **Undo completion** buttons. Unrecognized lines remain manual items. A passed manual item is your confirmation, not an automated verification. Physical page limits are checked only for PDFs; unreadable text remains unchecked. Rules reevaluate when files change and can be exported with their original instructions and status.

`npm run evaluate` runs 20 hand-authored synthetic regression cases and writes `docs/EVALUATION.md`. This is a reproducible baseline, not measured student impact or independent accuracy validation. The GitHub workflow runs unit tests, evaluation, production build and browser/accessibility tests on pushes and pull requests.


## On-device OCR

Choose **Read scanned text** under a PDF. Select up to 10 pages per run (for example `1,3-5`) and choose English or English + Hindi. Sparse/textless pages are suggested by default; you can change the page selection. OCR renders PDF pages to bounded images and recognizes them with a local Tesseract worker. Progress and cancellation are available.

Compare each image with its editable extraction, then click **Use reviewed text**. Until then, all existing checks continue to use the original extraction. Applying OCR replaces only the selected text pages, preserves native text on other pages, invalidates old reports and manual completions, and records OCR provenance. It does not rewrite the PDF. Empty recognition stays unchecked. Engine confidence only triggers a review warning; it is not a verified accuracy score. Printed scans work best; handwriting, poor images and complex layouts can fail.

The worker, WebAssembly cores and traineddata are served from this app. `npm run prepare:ocr` copies installed runtime assets into ignored `public/ocr/`; dev/build run it automatically. No document is uploaded and no third-party OCR endpoint is contacted. Language data is not saved by Tesseract in IndexedDB; ordinary browser caching of engine assets is possible. Original files and page previews remain in tab memory. English/Hindi packs come from the `@tesseract.js-data` packages and notices are bundled in `public/licenses`.

## Visual PDF evidence

Open a PDF finding to see the original page with page navigation and 75–200% zoom. A uniquely matched excerpt highlights the text lines containing it and scrolls into view. These are approximate line boundaries, not exact character selection. Repeated or missing excerpts receive no highlight. You can hide highlights and expand the extracted text for the current page.

Pages whose text was replaced by reviewed OCR show the original scan alongside the reviewed text, without assigning image coordinates to edited words. Rendering stays in the browser using the original file retained in tab memory; PDFs are not uploaded or modified. DOCX and TXT evidence continues to use extracted text.
