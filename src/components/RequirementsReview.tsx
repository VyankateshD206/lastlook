import { useEffect, useState } from "react";
import { Check, ClipboardCheck, Download, Plus, X } from "lucide-react";
import {
  checkRule,
  suggestRules,
  type Rule,
  type RuleKind,
} from "../lib/requirements";
import { roles, type Doc, type Role } from "../lib/review";
const kinds: Record<RuleKind, string> = {
  required: "Required document",
  words: "Maximum words",
  pages: "Maximum PDF pages",
  size: "Maximum size (MB)",
  manual: "Manual requirement",
};
export default function RequirementsReview({ docs }: { docs: Doc[] }) {
  const [instructions, setInstructions] = useState("");
  const [rules, setRules] = useState<Rule[]>([]);
  useEffect(() => {
    setRules((current) =>
      current.map((rule) => (rule.done ? { ...rule, done: false } : rule)),
    );
  }, [docs]);
  function edit(id: string, patch: Partial<Rule>) {
    setRules((current) =>
      current.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    );
  }
  const results = rules.map((r) => checkRule(r, docs));
  function exportChecklist() {
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              tool: "LastLook application checklist",
              createdAt: new Date().toISOString(),
              instructions,
              rules: rules.map((r, i) => ({ ...r, result: results[i] })),
              scope:
                "Rules are user-confirmed. Parsing is limited to supported phrases; review all original instructions. Manual confirmations are user attestations, not automated verification.",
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
    a.download = "lastlook-application-checklist.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section
      className="panel requirements-panel"
      aria-labelledby="requirements-title"
    >
      <div className="section-heading">
        <div>
          <h2 id="requirements-title">
            Check the actual application requirements
          </h2>
          <p>
            Turn instructions into a checklist you can verify, edit and apply to
            your files.
          </p>
        </div>
        <ClipboardCheck size={23} aria-hidden="true" />
      </div>
      <div className="requirements-input">
        <label htmlFor="application-instructions" className="field-label">
          Application instructions
        </label>
        <textarea
          id="application-instructions"
          value={instructions}
          maxLength={15000}
          rows={4}
          placeholder="Paste the instructions, for example: Submit a resume and cover letter. Cover letter: maximum 250 words. Files must not exceed 2 MB."
          onChange={(e) => {
            setInstructions(e.target.value);
            setRules([]);
          }}
        />
        <div className="originality-actions">
          <button
            className="button primary"
            disabled={!instructions.trim()}
            onClick={() => setRules(suggestRules(instructions))}
          >
            Suggest checklist
          </button>
          <button
            className="text-button"
            onClick={() => {
              setInstructions(
                "Submit a resume, cover letter and transcript.\nCover letter: maximum 250 words.\nFiles must not exceed 2 MB.\nVerify that your signature is included where requested.",
              );
              setRules([]);
            }}
          >
            Use example instructions
          </button>
        </div>
        <p className="coverage-note">
          Suggestions are not confirmed automatically. Check the document type
          and limit against the original wording. Unsupported instructions
          remain manual items. Up to 30 suggestions are shown; review the full
          brief.
        </p>
      </div>
      {rules.length > 0 && (
        <>
          <div className="checklist-summary">
            <strong>
              {results.filter((r) => r.status === "pass").length} of{" "}
              {rules.length} requirements passed
            </strong>
            <span>
              {results.filter((r) => r.status === "attention").length} need
              attention ·{" "}
              {results.filter((r) => r.status === "not-checked").length} not
              checked
            </span>
          </div>
          <div className="requirement-list">
            {rules.map((r, i) => (
              <article key={r.id} className="requirement-row">
                <div className="requirement-source">
                  <strong>From the instructions</strong>
                  <blockquote>{r.source}</blockquote>
                  {r.kind === "manual" && (
                    <label>
                      Manual item text
                      <textarea
                        aria-label={`Manual item text for requirement ${i + 1}`}
                        value={r.source}
                        maxLength={2000}
                        rows={2}
                        onChange={(e) =>
                          edit(r.id, {
                            source: e.target.value,
                            confirmed: false,
                            done: false,
                          })
                        }
                      />
                    </label>
                  )}
                  <button
                    className="icon-button"
                    aria-label={`Remove requirement ${i + 1}`}
                    onClick={() =>
                      setRules((items) =>
                        items.filter((item) => item.id !== r.id),
                      )
                    }
                  >
                    <X size={17} />
                  </button>
                </div>
                <div className="rule-controls">
                  <label>
                    Check
                    <select
                      aria-label={`Check type for requirement ${i + 1}`}
                      value={r.kind}
                      onChange={(e) =>
                        edit(r.id, {
                          kind: e.target.value as RuleKind,
                          confirmed: false,
                        })
                      }
                    >
                      {Object.entries(kinds).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {r.kind !== "manual" && (
                    <label>
                      Apply to
                      <select
                        aria-label={`Document type for requirement ${i + 1}`}
                        value={r.target}
                        onChange={(e) =>
                          edit(r.id, {
                            target: e.target.value as Role | "all",
                            confirmed: false,
                          })
                        }
                      >
                        <option value="all">Each document</option>
                        {Object.entries(roles).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {!["manual", "required"].includes(r.kind) && (
                    <label>
                      Limit
                      <input
                        aria-label={`Limit for requirement ${i + 1}`}
                        type="number"
                        min="0.001"
                        step="any"
                        value={r.limit}
                        onChange={(e) =>
                          edit(r.id, {
                            limit: Number(e.target.value),
                            confirmed: false,
                          })
                        }
                      />
                    </label>
                  )}
                </div>
                <div className="rule-confirmations">
                  <label>
                    <input
                      type="checkbox"
                      checked={r.confirmed}
                      onChange={(e) =>
                        edit(r.id, { confirmed: e.target.checked })
                      }
                    />
                    I confirmed this interpretation
                  </label>
                  {r.kind === "manual" && (
                    <label>
                      <input
                        type="checkbox"
                        checked={r.done}
                        onChange={(e) => edit(r.id, { done: e.target.checked })}
                      />
                      I completed this manual requirement
                    </label>
                  )}
                </div>
                <div className={`rule-result ${results[i].status}`}>
                  <strong>
                    {results[i].status === "pass" ? (
                      <>
                        <Check size={15} aria-hidden="true" /> Passed
                      </>
                    ) : results[i].status === "attention" ? (
                      "Needs attention"
                    ) : (
                      "Not checked"
                    )}
                  </strong>
                  <p>{results[i].detail}</p>
                </div>
              </article>
            ))}
          </div>
          <div className="originality-actions">
            <button className="button secondary" onClick={exportChecklist}>
              <Download size={16} aria-hidden="true" /> Export checklist
            </button>
            <button
              className="text-button"
              disabled={rules.length >= 30}
              onClick={() =>
                setRules((current) => [
                  ...current,
                  {
                    id: crypto.randomUUID(),
                    kind: "manual",
                    target: "all",
                    limit: 0,
                    source:
                      "Additional requirement — review your original instructions.",
                    confirmed: false,
                    done: false,
                  },
                ])
              }
            >
              <Plus size={15} aria-hidden="true" /> Add manual item
            </button>
          </div>
        </>
      )}
    </section>
  );
}
