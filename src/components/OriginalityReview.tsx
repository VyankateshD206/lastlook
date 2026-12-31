import { useState } from "react";
import { ScanText, Download } from "lucide-react";
import { checkOriginality, type Originality } from "../lib/originality";
import type { Doc } from "../lib/review";
export default function OriginalityReview({ docs }: { docs: Doc[] }) {
  const [source, setSource] = useState("");
  const [label, setLabel] = useState("Reference text");
  const [results, setResults] = useState<Originality[] | null>(null);
  function download() {
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              tool: "LastLook source comparison",
              referenceLabel: label,
              createdAt: new Date().toISOString(),
              coverage:
                "Exact normalized matches of at least 8 words against the supplied reference only. No web or academic database search. Similarity is not proof of plagiarism. OCR text may include recognition errors or user corrections. AI authorship is not determined.",
              results,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "lastlook-source-comparison.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section
      className="panel originality-panel"
      aria-labelledby="originality-title"
    >
      <div className="section-heading">
        <div>
          <h2 id="originality-title">Source similarity & writing review</h2>
          <p>
            Compare your documents against a reference you provide. Everything
            stays in this tab.
          </p>
        </div>
        <ScanText size={22} aria-hidden="true" />
      </div>
      <div className="originality-input">
        <label className="field">
          Source title or citation
          <input
            value={label}
            maxLength={200}
            onChange={(e) => {
              setLabel(e.target.value);
              setResults(null);
            }}
            placeholder="e.g. Article title, author or source URL"
          />
        </label>
        <div className="field">
          <label htmlFor="reference-text">Reference text</label>
          <textarea
            id="reference-text"
            value={source}
            maxLength={100000}
            rows={5}
            onChange={(e) => {
              setSource(e.target.value);
              setResults(null);
            }}
            placeholder="Paste a source passage to compare against your uploaded documents (at least 8 words)."
          />
        </div>
        <p className="coverage-note">
          This checks matching passages against this reference only. It does not
          search the internet, detect paraphrasing, or determine plagiarism.
          Quoted and properly cited passages can match.
        </p>
        <div className="originality-actions">
          <button
            className="button primary"
            disabled={!docs.length}
            onClick={() => setResults(checkOriginality(docs, source))}
          >
            Compare sources & review writing
          </button>
          {results && (
            <button className="button secondary" onClick={download}>
              <Download size={16} aria-hidden="true" /> Export comparison
            </button>
          )}
        </div>
      </div>
      {results && (
        <div className="originality-results" aria-live="polite">
          {results.map((r) => (
            <article key={r.docId} className="originality-result">
              <h3>{r.file}</h3>
              <p className="coverage-note">
                {r.status === "not-checked"
                  ? `Comparison incomplete: ${r.reason}`
                  : `${r.overlapPercent}% of extracted words overlap with “${label || "Reference text"}” (${r.matchedWords} of ${r.totalWords} words).`}
              </p>
              {r.passages.length > 0 && (
                <details>
                  <summary>
                    {r.passages.length} matching passage
                    {r.passages.length === 1 ? "" : "s"} (up to 30 displayed)
                  </summary>
                  {r.passages.map((p, i) => (
                    <div className="comparison-passage" key={i}>
                      <strong>
                        {r.file.toLowerCase().endsWith(".pdf")
                          ? "Page"
                          : "Section"}{" "}
                        {p.page} · {p.words} words
                      </strong>
                      <p>Document</p>
                      <blockquote>{p.quote}</blockquote>
                      <p>Reference: {label}</p>
                      <blockquote>{p.sourceQuote}</blockquote>
                    </div>
                  ))}
                </details>
              )}
              {r.status === "checked" && !r.passages.length && (
                <p>
                  No matching passages of 8 or more words were found in the
                  supplied reference.
                </p>
              )}
              <div className="writing-review">
                <h4>AI-assisted writing review</h4>
                <p>
                  <strong>AI authorship: not determined.</strong> We do not
                  assign an AI-written probability. Wording alone cannot
                  reliably establish authorship, particularly for short
                  documents and résumé bullet points.
                </p>
                {!r.totalWords ? (
                  <p>
                    Writing review was not performed: no readable words were
                    found.
                  </p>
                ) : r.writingSignals.length ? (
                  r.writingSignals.map((s, i) => (
                    <div key={i} className="comparison-passage">
                      <strong>
                        Self-referential wording ·{" "}
                        {r.file.toLowerCase().endsWith(".pdf")
                          ? "Page"
                          : "Section"}{" "}
                        {s.page}
                      </strong>
                      <blockquote>{s.quote}</blockquote>
                      <p>{s.explanation}</p>
                    </div>
                  ))
                ) : (
                  <p>
                    No explicit AI self-references found in readable text. This
                    is not evidence of human authorship.
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
