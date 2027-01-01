# LastLook

**Catch mistakes before you hit send.** Drop your application files to spot wrong company names, mismatched details and leftover placeholders. Checked privately on your device. LastLook is a browser-local pre-flight review for student applications and assignments.

[Use LastLook](https://lastlook-document-review.scentedcastle1024.chatgpt.site/)

## Start a review

1. Drop PDF, DOCX or TXT files. LastLook detects likely document types from contents, with filenames as a fallback. Check the editable type selectors. Once files are added, the upload area shrinks to an **Add more files** row that also accepts drops.
2. Enter the target organization. A single unambiguous résumé header can suggest your name and email; review or edit them. Conflicting résumé details remain blank, and your edits take priority.
3. Use **Review my documents** below setup on desktop, or in the fixed bottom bar on mobile. Open a warning to inspect the source text or original PDF. Correct the original, replace the file, and review again.
4. Use **Advanced** for student presets, required attachments, file-size limits and an editable application checklist. “Do not include” creates an excluded-attachment check; optional or uncertain instructions stay manual. Separate document limits remain scoped, and suffix wording such as “250 words or fewer” is supported. These are optional starting points, not program requirements or eligibility checks.
5. Export a text/JSON report or a ZIP containing renamed document copies and a checklist. Acknowledging a finding keeps it in the report; input changes clear stale results.

**Try an example** loads actual synthetic PDFs with deliberate errors. **Load corrected example** replaces them with corrected files. Both use the same parser and rules as your files. Regenerate them with `npm run samples`.

## What it checks

- **Wrong-company leakage:** recipient/application phrases, company-specific praise in cover letters and explicit joining/application intent across all readable document types, even when the intended company also appears. Warnings include the exact source excerpt. Ordinary tool mentions and past employment are not treated as recipient evidence.
- **Cross-document consistency:** GPA/CGPA/CPI and written-out grade-point-average labels, graduation dates, applicant email and phone numbers. Explicit roll/student identifiers are compared across any file pair. Compares two résumés, résumé/transcript academic fields, and résumé/cover-letter contact fields. Unlabeled contacts must be in the applicant header; ambiguous fields and incompatible grade scales are left for manual review.
- **Unfinished documents:** bracketed/angle-bracket template fields, explicit TODO markers, missing required files, exact duplicates, file-size limits, messy filenames, malformed/template URLs, dangling figure/appendix references, Word comments/revisions and embedded properties. A Todo app project is ordinary résumé content.
- **Visual evidence:** open the original PDF page, navigate and zoom, and see approximate line highlights when an excerpt has a unique location. DOCX and TXT show extracted text.
- **Scans:** local English or English + Hindi OCR, selected pages, progress/cancellation, and editable text reviewed alongside the original scan before use. OCR does not rewrite the PDF or invent highlight coordinates for corrected text.

Up to 10 files, 20 MB each; PDFs up to 40 pages; DOCX expansion capped at 50 MB. Reports show passed checks, warnings, “Must fix” items and coverage gaps. These are rule outcomes, not an acceptance decision.

## Privacy

Documents, extracted text and expected details stay in tab memory. There is no processing backend, cloud AI, analytics or upload endpoint. Refresh, close the tab or choose **New review** to clear the workspace. Only the theme preference is saved in localStorage. Fonts, workers, OCR models and samples are served from the app; a service worker precaches these application assets for offline use. User documents, extracted text and reports are never placed in this cache. Downloads may contain personal details. Hosting access logs, browser extensions and downloaded files remain outside LastLook's control.

## Run locally

Requires Node.js 24+ and npm. No API keys or database are needed.

```sh
npm ci
npm run dev
```

```sh
npm test                  # deterministic rule and intake regressions
npm run evaluate          # synthetic evaluation → docs/EVALUATION.md
npm run build             # prepares local OCR assets, checks TS, builds dist/
npm run preview -- --port 5173
npm run test:browser       # requires preview running on 127.0.0.1:5173
npm run format:check
```

Install matching Chromium with `npx playwright install chromium` when needed. CI runs unit tests, synthetic evaluation, production build and browser workflows in both dark-default and saved-light themes, including real PDF/DOCX extraction, OCR, ZIP exports, accessibility and outbound-request checks. The synthetic evaluation is a regression baseline, not independent accuracy validation or measured student impact.

For Vercel, import this repository as **Vite**, use root `./`, install `npm ci`, build `npm run build`, and output `dist`. No environment variables are needed. Keep the build script so the OCR assets are included.

## Architecture

| Module | Responsibility |
| --- | --- |
| `src/lib/document-client.ts`, `document.worker.ts` | Isolated, timed worker jobs for extraction, review and ZIP assembly; namespaced messages avoid PDF.js protocol collisions |
| `src/lib/parse-core.ts`, `document-type.ts` | PDF.js/Mammoth/JSZip extraction, bounded inspection, SHA-256 duplicate fingerprints and local type detection |
| `src/lib/applicant.ts`, `review.ts` | Applicant-header candidates, contact suggestions, expected identity checks, placeholders and reports |
| `src/lib/consistency.ts`, `recipient.ts`, `preflight.ts` | Cross-file evidence, company leakage, reference checks and a unified report |
| `src/lib/inspection.ts` | Word XML revisions/comments, properties, filenames and local link hygiene |
| `src/lib/requirements.ts` | Editable instruction-derived checklist rules and explicit manual confirmations |
| `src/lib/bundle.ts` | Safely renamed copies, optional property cleanup and a manifest recording cleanup scope/failures |
| `src/lib/ocr.ts`, `ocr-policy.ts`, `pdf-evidence.ts` | Bounded local recognition, reviewed-text provenance and unique excerpt positioning |
| `src/App.tsx`, `src/components/` | Review state, input invalidation, evidence dialogs, theme and exports |
| `scripts/`, `tests/` | Reproducible samples/assets, evaluation and unit/browser verification |

Parsing, review and ZIP jobs run off the main thread. PDF viewing/rasterization stays on the UI thread; Tesseract recognizes in its own worker. Memory and device limits still apply. `predev` and `prebuild` copy installed OCR assets to ignored `public/ocr/`; no third-party OCR endpoint is contacted.

## Limits that matter

- These are deterministic heuristics. They do not recognize every organization alias, sentence structure, document type or name format. Name checks accept full phrases and complete surname-first comma records; initials may need review. Automatic suggestions are editable, not identity verification.
- Grades require one unambiguous cumulative value per file. Scales are not converted; different programs, reporting periods or intentional contact alternatives can explain differences. Unlabeled dates are not compared; year-only dates compare only the year.
- Figure checks inspect extracted captions/headings within one file marked **Other document**. Image captions and separate attachments need manual review. Links are never fetched or probed for online availability.
- Unreadable or empty pages stay explicitly unchecked. OCR can misread handwriting, complex layouts and poor images. DOCX is shown as a reflowable text section, not physical pages.
- ZIP cleanup is optional and off by default. It removes supported PDF Info/XMP and DOCX core/custom/app properties. It does not resolve comments/revisions, remove annotations/attachments, redact visible content or apply OCR to files. PDF rewriting may invalidate digital signatures. Failures retain original bytes and are recorded in the manifest; reports describe originals. Re-upload exported copies for another review.
- Reports are capped at 250 findings plus an explicit limit warning; links and candidate fields are bounded. Signatures, grades, authenticity, live links, eligibility and application acceptance are not verified. Scholarship presets are local readiness checklists with no financial-advice or GradBuddy integration.

## Credits and AI disclosure

AI coding assistance was used for planning, implementation, documentation and testing. Document review uses deterministic local rules; Tesseract models recognize scanned text. Open-source packages are credited in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), with notices distributed in the build. Run `node scripts/licenses.mjs` to regenerate notices.

Theme craft follows [unslop by Damir Sokolovsky (@heydamir)](https://heydamir.design/unslop), CC BY 4.0. The interface uses Manrope, LastLook green and shared graphite/light semantic tokens. Original PDF pages and scans keep their source appearance. The local 21st checker supports UI review.

## Offline use

Open the production site online once and wait for **Offline ready** beside the review action before disconnecting. The app precaches its static build, parsing/PDF workers, fonts, synthetic PDFs and English/Hindi OCR models (about 40 MB). You can then reload offline, add local PDF/DOCX/TXT files, run reviews, inspect PDFs, use samples, recognize scans and export reports/ZIPs. Your files are still cleared on reload.

Only build-listed same-origin GET assets are cached; no document upload, report, arbitrary URL or extracted text enters the cache. Cache versions are updated with the build; one prior asset version is retained for already-open tabs. Browsers can evict cached data, private browsing/storage restrictions can prevent setup, and a first visit without a connection cannot install the app. Setup failures are shown explicitly; reconnect and reload to retry. Development mode uses Vite and does not offer the production offline cache. The cache lifecycle follows the [service-worker model documented by MDN](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers).
