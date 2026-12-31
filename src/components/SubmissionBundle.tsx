import { useState } from "react";
import { Download } from "lucide-react";
import { bundleNames } from "../lib/bundle-names";
import type { Doc } from "../lib/review";
export default function SubmissionBundle({
  docs,
  name,
  busy,
  onExport,
}: {
  docs: Doc[];
  name: string;
  busy: boolean;
  onExport: (clean: boolean) => void;
}) {
  const [clean, setClean] = useState(false);
  const names = bundleNames(docs, name);
  return (
    <details className="submission-bundle">
      <summary>Export a submission bundle</summary>
      <p>
        Download renamed copies, this report and your checklist in one ZIP.
        Originals stay unchanged.
      </p>
      <ul>
        {docs.map((doc, i) => (
          <li key={doc.id}>
            <span>{doc.name}</span>
            <strong>{names[i]}</strong>
          </li>
        ))}
      </ul>
      <label className="bundle-option">
        <input
          type="checkbox"
          checked={clean}
          disabled={busy}
          onChange={(e) => setClean(e.target.checked)}
        />{" "}
        Remove supported document properties from copies
      </label>
      {clean && (
        <p className="coverage-note">
          PDF: document Info and catalog XMP. DOCX: core/custom properties and
          Template/Company/Manager. Comments, tracked changes, annotations and
          attachments remain. PDF rewriting may invalidate digital signatures;
          use originals for signed files. Cleanup failures retain the original
          and are recorded in the manifest.
        </p>
      )}
      <p className="coverage-note">
        OCR corrections do not change the PDF. This report describes the
        uploaded originals; re-upload exported copies to check them. The ZIP may
        contain personal information.
      </p>
      <button
        className="button secondary"
        disabled={busy}
        onClick={() => onExport(clean)}
      >
        <Download size={16} aria-hidden="true" /> Download submission ZIP
      </button>
    </details>
  );
}
