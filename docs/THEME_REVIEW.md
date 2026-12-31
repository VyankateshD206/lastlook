# Theme review

The user approved graphite surfaces, soft white text, LastLook green and Manrope, preserving the existing layout. This was a polish pass, not a new visual identity.

Product: a private review desk for student submissions. Character: calm, exact, dependable. World: graphite around the original document. Moments: paired source evidence and meaningful report statuses. Signature: the existing check mark and green accent.

## Audit

- Color: many similar green text shades and hardcoded light surfaces made complete theme coverage difficult.
- Type: brand and section headings used 750–800 weight; number alignment was not explicit.
- Spacing: sidebar padding and navigation gaps did not share a consistent control rhythm.
- Compatibility: dialogs render in a portal, and native controls, OCR editors and PDF toolbars all needed the same palette. Original media must keep its appearance.

## Passes

1. Spacing: 32/20 sidebar padding, 4px nav gap, 40px desktop rows, 64px utility bar and 44px theme control. Existing section order and content remain.
2. Color: shared dark/light semantic tokens cover surfaces, text, focus, controls and status states. Dark uses surface steps with no colored glows; light retains the green identity.
3. Icons: retained Lucide with a common 1.5 stroke; Sun/Moon explain the theme action.
4. Copy: concise Light theme / Dark theme action labels; help now explains résumé pairs and the preference-only storage exception.
5. Type: retained Manrope, reduced heavy headings to 600 and enabled tabular figures.
6. Layout: retained the review desk. The small-screen utility bar keeps the theme button accessible without a cramped breadcrumb.
7. Details: visible focus, native color-scheme, autofill colors, blocked-storage fallback and cross-tab preference synchronization. Theme changes preserve document results.
8. Visuals: real paired evidence remains the focal content. PDF pages and OCR images are never inverted. No generated image was needed.
9. Motion: no decorative animation added; existing reduced-motion behavior is retained.

## Validation

The 21st registry could not be searched without sign-in, and Taste recall was unavailable in the installed CLI. Existing LastLook components and identity were the reference. The offline 21st checker reported no errors or warnings. Playwright runs the full workflow matrix in dark-default and saved-light modes, covering mobile overflow, accessibility, actual OCR and ZIP exports, theme persistence, and original-paper appearance.

Design guidance: [unslop by Damir Sokolovsky (@heydamir)](https://heydamir.design/unslop), CC BY 4.0.
