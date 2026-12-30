# LastLook

One final document review before an application is submitted. The core workflow is add files, set expected details, run deterministic checks, inspect evidence, replace incorrect files, and export a review report.

The product is a browser-local app. It does not require an account, API key, model, database or institution integration. Supported inputs are text-based PDF, DOCX and plain text. Unsupported, scanned, encrypted or unreadable files must be reported as requiring manual review, never silently marked clean.

The differentiating work is content consistency across documents, contextual organization checks, source evidence, reviewable findings, stale-result invalidation and an explicit distinction between checked, not checked and acknowledged findings. Expected identity always comes from the user. The app never authenticates documents or predicts application acceptance.

## Visual direction

A working document review desk: quiet white surfaces, forest green actions, graphite text and a pale mint review summary. Manrope provides readable headings and controls. Amber and red describe actual review states. A compact left navigation rail anchors the workspace; file rows and a source drawer keep the document itself central. Avoid marketing cards, decorative motion and invented statistics.

## Acceptance

- Actual files are parsed, including the downloadable synthetic demonstration files.
- Every content finding has file/page evidence; a missing item has a requirement reference.
- Changing inputs invalidates results and acknowledgements.
- Failed extraction prevents an all-clear summary.
- Acknowledgement preserves findings in exported reports.
- Uploaded contents remain in memory and are cleared on reload or explicit reset.
- No network requests are needed to analyze user documents.
