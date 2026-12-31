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
  excluded: "Excluded document",
  words: "Maximum words",
  pages: "Maximum PDF pages",
  size: "Maximum size (MB)",
  manual: "Manual requirement",
};
function title(rule: Rule) {
  const target = rule.target === "all" ? "Each document" : roles[rule.target];
  if (rule.kind === "required") return `${target} included`;
  if (rule.kind === "excluded") return `${target} not included`;
  if (rule.kind === "manual") return rule.source;
  return `${target}: up to ${rule.limit} ${rule.kind === "size" ? "MB" : rule.kind === "pages" ? "PDF pages" : "words"}`;
}
export type Checklist = { instructions: string; rules: Rule[] };
export default function RequirementsReview({
  docs,
  value,
  onChange,
}: {
  docs: Doc[];
  value: Checklist;
  onChange: (next: Checklist) => void;
}) {
  const { instructions, rules } = value;
  function setRules(next: Rule[] | ((current: Rule[]) => Rule[])) {
    onChange({
      instructions,
      rules: typeof next === "function" ? next(rules) : next,
    });
  }
  function edit(id: string, patch: Partial<Rule>) {
    setRules((current) =>
      current.map((r) =>
        r.id === id ? { ...r, ...patch, confirmed: false } : r,
      ),
    );
  }
  const results = rules.map((r) => checkRule(r, docs));
  const pending = rules.filter((r) => !r.confirmed).length;
  function exportChecklist() {
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              tool: "LastLook application checklist",
              createdAt: new Date().toISOString(),
              instructions,
              files: docs.map((d) => ({ name: d.name, ocr: d.ocr || null })),
              rules: rules.map((r, i) => ({ ...r, result: results[i] })),
              scope:
                "Suggestions are applied explicitly by the user. Parsing is limited to supported phrases; review the original instructions. Manual completions are user attestations.",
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
          <h2 id="requirements-title">Application checklist</h2>
          <p>
            Paste the instructions, review the suggestions, then apply them in
            one click.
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
          rows={3}
          placeholder="For example: Submit a resume and cover letter. Cover letter: maximum 250 words. Files must not exceed 2 MB."
          onChange={(e) => {
            onChange({ instructions: e.target.value, rules: [] });
          }}
        />
        <div className="requirements-actions">
          <button
            className="button secondary"
            disabled={!instructions.trim()}
            onClick={() => setRules(suggestRules(instructions))}
          >
            Build checklist
          </button>
          <button
            className="text-button"
            onClick={() => {
              onChange({
                instructions:
                  "Submit a resume, cover letter and transcript.\nCover letter: maximum 250 words.\nFiles must not exceed 2 MB.\nVerify that your signature is included where requested.",
                rules: [],
              });
            }}
          >
            Use example instructions
          </button>
        </div>
      </div>
      {rules.length > 0 && (
        <>
          <div className="checklist-toolbar">
            <div>
              <strong>
                {pending
                  ? `${pending} suggested check${pending === 1 ? "" : "s"} to apply`
                  : `${results.filter((r) => r.status === "pass").length} of ${rules.length} requirements passed`}
              </strong>
              <p>
                {pending
                  ? "Review the list below. Expand a row only if you need to edit it."
                  : `${results.filter((r) => r.status === "attention").length} need attention · ${results.filter((r) => r.status === "not-checked").length} not checked`}
              </p>
            </div>
            <button
              className="button secondary"
              disabled={!pending}
              onClick={() =>
                setRules((current) =>
                  current.map((r) => ({ ...r, confirmed: true })),
                )
              }
            >
              {pending ? (
                "Apply checklist"
              ) : (
                <>
                  <Check size={16} aria-hidden="true" /> Checklist applied
                </>
              )}
            </button>
          </div>
          <div className="compact-requirement-list">
            {rules.map((r, i) => (
              <article key={r.id} className="compact-requirement">
                <div className="compact-rule-heading">
                  <h3>{title(r)}</h3>
                  <span
                    className={`rule-state ${!r.confirmed ? "pending" : results[i].status}`}
                  >
                    {!r.confirmed
                      ? "Suggested"
                      : results[i].status === "pass"
                        ? "Passed"
                        : results[i].status === "attention"
                          ? "Needs attention"
                          : r.kind === "manual"
                            ? "Manual review"
                            : "Not checked"}
                  </span>
                </div>
                {r.confirmed && (
                  <p className="compact-rule-detail">{results[i].detail}</p>
                )}
                <div className="compact-rule-actions">
                  <details className="rule-details">
                    <summary>
                      Edit or view source
                      <span className="sr-only"> for requirement {i + 1}</span>
                    </summary>
                    <div className="rule-editor">
                      <div className="requirement-source">
                        <strong>Original instruction</strong>
                        <blockquote>{r.source}</blockquote>
                      </div>
                      {r.kind === "manual" && (
                        <label className="manual-source-label">
                          Manual item text
                          <textarea
                            aria-label={`Manual item text for requirement ${i + 1}`}
                            value={r.source}
                            maxLength={2000}
                            rows={2}
                            onChange={(e) =>
                              edit(r.id, {
                                source: e.target.value,
                                done: false,
                              })
                            }
                          />
                        </label>
                      )}
                      <div className="rule-controls">
                        <label>
                          Check
                          <select
                            aria-label={`Check type for requirement ${i + 1}`}
                            value={r.kind}
                            onChange={(e) =>
                              edit(r.id, {
                                kind: e.target.value as RuleKind,
                                done: false,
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
                        {!["manual", "required", "excluded"].includes(
                          r.kind,
                        ) && (
                          <label>
                            Limit
                            <input
                              aria-label={`Limit for requirement ${i + 1}`}
                              type="number"
                              min="0.001"
                              step="any"
                              value={r.limit}
                              onChange={(e) =>
                                edit(r.id, { limit: Number(e.target.value) })
                              }
                            />
                          </label>
                        )}
                      </div>
                      <button
                        className="text-button remove-rule"
                        aria-label={`Remove requirement ${i + 1}`}
                        onClick={() =>
                          setRules((current) =>
                            current.filter((item) => item.id !== r.id),
                          )
                        }
                      >
                        <X size={14} aria-hidden="true" /> Remove check
                      </button>
                    </div>
                  </details>
                  {r.kind === "manual" && (
                    <button
                      className="button secondary manual-completion"
                      disabled={!r.confirmed}
                      aria-pressed={r.done}
                      aria-label={`${r.done ? "Undo completion of" : "Complete"} manual requirement ${i + 1}`}
                      onClick={() =>
                        setRules((current) =>
                          current.map((item) =>
                            item.id === r.id
                              ? { ...item, done: !item.done }
                              : item,
                          ),
                        )
                      }
                    >
                      {r.done ? "Undo completion" : "Mark complete"}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          <div className="checklist-bottom">
            <p>
              Checks cover supported wording only. Unsupported instructions
              remain manual items. Review your full brief; up to 30 suggestions
              are shown.
            </p>
            <div className="requirements-actions">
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
                        "Additional requirement — edit this item to describe your check.",
                      confirmed: false,
                      done: false,
                    },
                  ])
                }
              >
                <Plus size={15} aria-hidden="true" /> Add manual item
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
