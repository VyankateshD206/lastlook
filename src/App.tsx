import PdfEvidence from "./components/PdfEvidence";
import ThemeToggle from "./components/ThemeToggle";
import OfflineStatus from "./components/OfflineStatus";
import { applyReviewedOcr } from "./lib/ocr-policy";
import OcrReview from "./components/OcrReview";
import RequirementsReview, {
  type Checklist,
} from "./components/RequirementsReview";
import SubmissionBundle from "./components/SubmissionBundle";
import { documentJob } from "./lib/document-client";
import { presets } from "./lib/presets";
import { resumeDetails } from "./lib/applicant";
import { suggestRules, checkRule } from "./lib/requirements";
import type { Preflight } from "./lib/preflight";
import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Check,
  FileText,
  Plus,
  Upload,
  ShieldCheck,
  X,
  Download,
  SearchCheck,
  CircleHelp,
  LockKeyhole,
  RotateCcw,
  TriangleAlert,
  CircleCheck,
  ChevronRight,
  ScanText,
  Files,
  LoaderCircle,
  ExternalLink,
  ClipboardCheck,
} from "lucide-react";
import { parseFile } from "./lib/parse";
import {
  defaults,
  roles,
  reportText,
  type Doc,
  type Expectations,
  type Finding,
  type Role,
} from "./lib/review";
const iconProps = { size: 18, "aria-hidden": true as const };
const sampleExpected: Expectations = {
  name: "Alex Morgan",
  email: "alex@example.com",
  organization: "Northstar Labs",
  maxMB: 5,
  required: ["resume", "cover-letter", "transcript"],
};
function saveFile(
  content: string | Blob,
  name: string,
  type = "text/plain;charset=utf-8",
) {
  const url = URL.createObjectURL(
    content instanceof Blob ? content : new Blob([content], { type }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function App() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [checklist, setChecklist] = useState<Checklist>({
    instructions: "",
    rules: [],
  });
  const [preset, setPreset] = useState("");
  const [checklistExpanded, setChecklistExpanded] = useState(true);
  const editedDetails = useRef(new Set<"name" | "email">());
  useEffect(() => {
    const suggested = resumeDetails(docs);
    setExpected((current) => ({
      ...current,
      name: editedDetails.current.has("name") ? current.name : suggested.name,
      email: editedDetails.current.has("email")
        ? current.email
        : suggested.email,
    }));
  }, [docs]);
  const [extras, setExtras] = useState<Pick<Preflight, "passed" | "coverage">>({
    passed: [],
    coverage: [],
  });
  const [expected, setExpected] = useState<Expectations>({ ...defaults });
  const [findings, setFindings] = useState<Finding[] | null>(null);
  const [ack, setAck] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState("all");
  const [dragging, setDragging] = useState(false);
  const [dialog, setDialog] = useState<
    "help" | "privacy" | "evidence" | "reset" | null
  >(null);
  const [selected, setSelected] = useState<Finding | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<Doc | null>(null);
  const originals = useRef(new Map<string, File>());
  const [ocrDoc, setOcrDoc] = useState<Doc | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    setChecklist((current) => ({
      ...current,
      rules: current.rules.map((rule) => ({ ...rule, done: false })),
    }));
  }, [docs]);
  function invalidate() {
    setExtras({ passed: [], coverage: [] });
    setFindings(null);
    setAck([]);
    setFilter("all");
  }
  function updateExpected<K extends keyof Expectations>(
    key: K,
    value: Expectations[K],
  ) {
    if (key === "name" || key === "email") editedDetails.current.add(key);
    setExpected((e) => ({ ...e, [key]: value }));
    invalidate();
  }
  async function addFiles(files: File[]) {
    if (busy) return;
    setNotice("");
    if (docs.length + files.length > 10) {
      setNotice(
        "A review can contain up to 10 files. Remove a file before adding more.",
      );
      return;
    }
    setBusy(true);
    invalidate();
    try {
      const parsed: Doc[] = [];
      for (const file of files) {
        const doc = await parseFile(file);
        originals.current.set(doc.id, file);
        parsed.push(doc);
      }
      setDocs((d) => [...d, ...parsed]);
    } catch {
      setNotice(
        "A file could not be processed. Try adding files one at a time.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function loadSample(fixed = false) {
    setBusy(true);
    setNotice("");
    invalidate();
    try {
      const parsed: Doc[] = [];
      const sampleFiles = new Map<string, File>();
      for (const role of ["resume", "cover-letter", "transcript"] as Role[]) {
        const response = await fetch(
          `/samples/${fixed ? "fixed" : "sample"}-${role}.pdf`,
        );
        if (!response.ok) throw Error();
        const file = new File([await response.blob()], `${role}.pdf`, {
          type: "application/pdf",
        });
        const doc = await parseFile(file);
        sampleFiles.set(doc.id, file);
        parsed.push(doc);
      }
      originals.current = sampleFiles;
      setDocs(parsed);
      editedDetails.current = new Set(["name", "email"]);
      setExpected({ ...sampleExpected });
      setNotice(
        fixed
          ? "Corrected synthetic files loaded. Run the review to compare."
          : "Synthetic example loaded. These are real PDFs with deliberate mistakes.",
      );
    } catch {
      setNotice(
        "The example files could not load. You can still add your own files.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function run() {
    if (
      expected.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(expected.email.trim())
    ) {
      setNotice(
        "Enter a complete contact email, or leave the email field empty.",
      );
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      invalidate();
      const result = await documentJob<Preflight>("review", {
        docs,
        expected,
        rules: checklist.rules,
      });
      setFindings(result.findings);
      setExtras({ passed: result.passed, coverage: result.coverage });
      setAck([]);
      setFilter("all");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Review could not complete.");
      return;
    } finally {
      setBusy(false);
    }
    setTimeout(
      () =>
        resultsRef.current?.scrollIntoView({
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
          block: "start",
        }),
      60,
    );
  }
  const openFindings = (findings || []).filter((f) => !ack.includes(f.id));
  const visible = (findings || []).filter(
    (f) =>
      filter === "all" ||
      (filter === "acknowledged"
        ? ack.includes(f.id)
        : filter === "attention" || filter === "review"
          ? f.severity === filter
          : !ack.includes(f.id)),
  );
  function evidence(f?: Finding, d?: Doc) {
    setSelected(f || null);
    setSelectedDoc(d || docs.find((doc) => doc.id === f?.docId) || null);
    setDialog("evidence");
  }
  const incomplete = docs.some(
    (d) => d.error || d.pages.some((p) => !p.trim()),
  );
  function exportReport(json = false) {
    if (!findings) return;
    if (json)
      saveFile(
        JSON.stringify(
          {
            product: "LastLook",
            generatedAt: new Date().toISOString(),
            expectations: expected,
            preset: presets.find((p) => p.id === preset)?.label || "Custom",
            checklist: {
              ...checklist,
              results: checklist.rules.map((r) => checkRule(r, docs)),
            },
            passed: extras.passed,
            coverageNotes: extras.coverage,
            files: docs.map(({ pages, ...d }) => ({
              ...d,
              sections: pages.length,
            })),
            findings: findings.map((f) => ({
              ...f,
              acknowledged: ack.includes(f.id),
            })),
            coverage:
              "Text-based document preflight; not authenticity, eligibility or acceptance verification.",
          },
          null,
          2,
        ),
        "lastlook-review.json",
        "application/json",
      );
    else saveFile(fullReport(), "lastlook-review.txt");
  }
  function fullReport() {
    return (
      reportText(docs, expected, findings || [], ack) +
      "\n\nPassed checks\n" +
      extras.passed.join("\n") +
      "\n\nCoverage\n" +
      extras.coverage.join("\n") +
      "\n\nApplication checklist\n" +
      checklist.rules
        .map((r) => `${r.source}: ${checkRule(r, docs).detail}`)
        .join("\n")
    );
  }
  async function exportBundle(cleanProperties: boolean) {
    if (!findings || busy) return;
    setBusy(true);
    setNotice("Preparing your submission bundle…");
    try {
      const files = docs.map((doc) => ({
        doc,
        file: originals.current.get(doc.id)!,
      }));
      if (files.some((f) => !f.file))
        throw Error(
          "An original file is no longer available. Add it again before exporting.",
        );
      const blob = await documentJob<Blob>(
        "bundle",
        {
          files,
          name: expected.name,
          cleanProperties,
          report: fullReport(),
          checklist: {
            ...checklist,
            results: checklist.rules.map((r) => checkRule(r, docs)),
          },
        },
        setNotice,
      );
      saveFile(blob, "lastlook-submission.zip");
      setNotice(
        "Submission ZIP prepared. Read the bundle manifest before submitting copied files.",
      );
    } catch (e) {
      setNotice(
        e instanceof Error ? e.message : "The bundle could not be prepared.",
      );
    } finally {
      setBusy(false);
    }
  }
  function applyPreset(id: string) {
    const next = presets.find((p) => p.id === id);
    if (!next) return;
    setPreset(id);
    setChecklistExpanded(true);
    setExpected((current) => ({
      ...current,
      required: next.required,
      organization: id === "course" ? "" : current.organization,
    }));
    setChecklist({
      instructions: next.instructions,
      rules: suggestRules(next.instructions),
    });
    invalidate();
  }
  const ocrFile = ocrDoc ? originals.current.get(ocrDoc.id) : undefined;
  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace">
        Skip to workspace
      </a>
      <aside className="sidebar">
        <a className="brand" href="#workspace" aria-label="LastLook home">
          <img src="/favicon.svg" alt="" />
          LastLook<span className="brand-dot">.</span>
        </a>
        <p className="sidebar-caption">A little certainty.</p>
        <nav aria-label="Main navigation">
          <a className="nav-item active" href="#workspace">
            <ClipboardCheck {...iconProps} /> Document review
          </a>
          <button className="nav-item" onClick={() => setDialog("help")}>
            <CircleHelp {...iconProps} /> How it works
          </button>
          <button className="nav-item" onClick={() => setDialog("privacy")}>
            <LockKeyhole {...iconProps} /> Privacy & your files
          </button>
        </nav>
        <div className="sidebar-note">
          <div className="mini-mark">
            <ShieldCheck size={24} aria-hidden="true" />
          </div>
          <h3>Your files stay yours.</h3>
          <p>Checked on your device. No account. No document uploads.</p>
          <button className="text-button" onClick={() => setDialog("privacy")}>
            Our privacy approach <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
        <div className="sidebar-bottom">
          <span className="version">LastLook / v1.0</span>
          <span>Made for the important details.</span>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <span className="breadcrumb">
            Workspace <ChevronRight size={14} aria-hidden="true" /> Document
            review
          </span>
          <div className="topbar-actions">
            <span className="local-badge">
              <LockKeyhole size={14} aria-hidden="true" /> Processed locally
            </span>
            <ThemeToggle />
          </div>
        </header>
        <main id="workspace">
          <div className="page-heading">
            <div>
              <h1>Catch mistakes before you hit send.</h1>
              <p>
                Drop your application files to spot wrong company names,
                mismatched details and leftover placeholders.
              </p>
              <p className="heading-privacy">
                Checked privately on your device.
              </p>
            </div>
            <button
              className="button secondary"
              disabled={busy || !docs.length}
              onClick={() => setDialog("reset")}
            >
              <Plus {...iconProps} /> New review
            </button>
          </div>
          {notice && (
            <div className="notice" role="status">
              {notice}
              <button
                aria-label="Dismiss message"
                onClick={() => setNotice("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          <fieldset className="workspace-fields" disabled={busy}>
            <legend className="sr-only">Document review inputs</legend>
            <div className="work-grid">
              <section
                className="panel documents-panel"
                aria-labelledby="documents-title"
              >
                <div className="section-heading">
                  <div>
                    <h2 id="documents-title">
                      Your documents{" "}
                      <span className="count">{docs.length}</span>
                    </h2>
                    <p>
                      Types are detected locally. You can change them below.
                    </p>
                  </div>
                  <Files size={21} className="muted" aria-hidden="true" />
                </div>
                <div
                  className={`dropzone ${docs.length ? "compact" : ""} ${dragging ? "dragging" : ""}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    void addFiles([...e.dataTransfer.files]);
                  }}
                >
                  {docs.length ? (
                    <button
                      className="add-more-files"
                      onClick={() => fileInput.current?.click()}
                    >
                      <Plus size={18} aria-hidden="true" />
                      {busy ? "Reading files…" : "Add more files"}
                    </button>
                  ) : (
                    <>
                      <div className="upload-mark">
                        <Upload size={25} aria-hidden="true" />
                      </div>
                      <h3>
                        {busy
                          ? "Reading your documents…"
                          : "Drop your files here"}
                      </h3>
                      <p>or choose them from your device</p>
                      <button
                        className="button secondary"
                        onClick={() => fileInput.current?.click()}
                      >
                        <Plus size={16} aria-hidden="true" /> Choose files
                      </button>
                      <small>
                        PDF, DOCX or TXT · Up to 20 MB each · 10 files
                      </small>
                    </>
                  )}
                  <input
                    ref={fileInput}
                    className="sr-only"
                    type="file"
                    aria-label="Choose documents"
                    accept=".pdf,.docx,.txt"
                    multiple
                    onChange={(e) => {
                      void addFiles([...(e.target.files || [])]);
                      e.target.value = "";
                    }}
                  />
                </div>
                {!!docs.length && (
                  <div className="file-list">
                    {docs.map((d) => (
                      <div className="file-row" key={d.id}>
                        <span
                          className={`file-icon ${d.error ? "file-error" : ""}`}
                        >
                          <FileText size={20} aria-hidden="true" />
                        </span>
                        <div className="file-main">
                          <button
                            className="file-name"
                            title={d.name}
                            onClick={() => evidence(undefined, d)}
                          >
                            {d.name}
                          </button>
                          <span className="file-meta">
                            {(d.size / 1024).toFixed(1)} KB <span>·</span>{" "}
                            {d.error
                              ? "Needs manual review"
                              : `${d.pages.length} ${d.name.endsWith(".pdf") ? "page(s)" : "text section(s)"}`}
                          </span>
                          <select
                            aria-label={`Document type for ${d.name}`}
                            value={d.role}
                            onChange={(e) => {
                              setDocs((items) =>
                                items.map((item) =>
                                  item.id === d.id
                                    ? { ...item, role: e.target.value as Role }
                                    : item,
                                ),
                              );
                              invalidate();
                            }}
                          >
                            {Object.entries(roles).map(([key, label]) => (
                              <option key={key} value={key}>
                                {label}
                              </option>
                            ))}
                          </select>
                          {d.ocr && (
                            <span className="ocr-file-label">
                              OCR text reviewed by you · original PDF unchanged
                            </span>
                          )}
                          {d.name.toLowerCase().endsWith(".pdf") &&
                            !d.error &&
                            originals.current.has(d.id) && (
                              <button
                                className="text-button ocr-trigger"
                                aria-label={`Read scanned text in ${d.name}`}
                                onClick={() => setOcrDoc(d)}
                              >
                                <ScanText size={14} aria-hidden="true" /> Read
                                scanned text
                              </button>
                            )}
                        </div>
                        <button
                          className="icon-button"
                          aria-label={`Remove ${d.name}`}
                          onClick={() => {
                            setDocs((items) =>
                              items.filter((x) => x.id !== d.id),
                            );
                            originals.current.delete(d.id);
                            invalidate();
                          }}
                        >
                          <X size={17} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="sample-row">
                  <span>Just looking around?</span>
                  <button
                    className="text-button"
                    onClick={() => void loadSample()}
                  >
                    Try an example <ChevronRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </section>
              <section
                className="panel expectations-panel"
                aria-labelledby="details-title"
              >
                <div className="section-heading">
                  <div>
                    <h2 id="details-title">Target details</h2>
                    <p>Add the company you are sending this application to.</p>
                  </div>
                </div>
                <label className="field">
                  Target organization{" "}
                  <span className="field-note">For cover letters</span>
                  <input
                    value={expected.organization}
                    placeholder="e.g. Northstar Labs"
                    maxLength={150}
                    onChange={(e) =>
                      updateExpected("organization", e.target.value)
                    }
                  />
                </label>
                <p className="autofill-note">
                  Name and email are suggested from an unambiguous résumé
                  header. Check them; your edits always take priority.
                </p>
                <label className="field">
                  Your full name
                  <input
                    value={expected.name}
                    placeholder="e.g. Alex Morgan"
                    autoComplete="off"
                    maxLength={150}
                    onChange={(e) => updateExpected("name", e.target.value)}
                  />
                </label>
                <label className="field">
                  Your contact email
                  <input
                    type="email"
                    value={expected.email}
                    placeholder="e.g. alex@example.com"
                    autoComplete="off"
                    maxLength={254}
                    onChange={(e) => updateExpected("email", e.target.value)}
                  />
                </label>
              </section>
            </div>
            <details className="advanced-setup">
              <summary>
                Advanced{" "}
                <span>Presets, required files & application checklist</span>
              </summary>
              <div className="advanced-content">
                <div className="preset-picker">
                  <label htmlFor="submission-preset">
                    Start with a student preset
                  </label>
                  <select
                    id="submission-preset"
                    value={preset}
                    onChange={(e) => applyPreset(e.target.value)}
                  >
                    <option value="" disabled>
                      Custom setup
                    </option>
                    {presets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <p>
                    Starting points only. Review your actual instructions;
                    presets do not establish eligibility.
                  </p>
                </div>
                <div className="required-block">
                  <p className="field-label">Required documents</p>
                  <div className="checkboxes">
                    {(
                      [
                        "resume",
                        "cover-letter",
                        "transcript",
                        "other",
                      ] as Role[]
                    ).map((role) => (
                      <label key={role}>
                        <input
                          type="checkbox"
                          checked={expected.required.includes(role)}
                          onChange={(e) =>
                            updateExpected(
                              "required",
                              e.target.checked
                                ? [...expected.required, role]
                                : expected.required.filter((x) => x !== role),
                            )
                          }
                        />
                        {roles[role]}
                      </label>
                    ))}
                  </div>
                </div>
                <label className="field inline-field">
                  Maximum file size
                  <select
                    value={expected.maxMB}
                    onChange={(e) =>
                      updateExpected("maxMB", Number(e.target.value))
                    }
                  >
                    {[1, 2, 5, 10, 20].map((n) => (
                      <option key={n} value={n}>
                        {n} MB per file
                      </option>
                    ))}
                  </select>
                </label>
                <details
                  className="checklist-setup"
                  open={checklistExpanded}
                  onToggle={(e) => setChecklistExpanded(e.currentTarget.open)}
                >
                  <summary>
                    Application checklist{" "}
                    <span>
                      {checklist.rules.length
                        ? `${checklist.rules.length} requirements`
                        : "Optional"}
                    </span>
                  </summary>
                  <RequirementsReview
                    docs={docs}
                    value={checklist}
                    onChange={(next) => {
                      setChecklist(next);
                      invalidate();
                    }}
                  />
                </details>
              </div>
            </details>
            <div
              className="review-action"
              role="group"
              aria-label="Document review actions"
            >
              <div className="review-action-inner">
                <button
                  className="button primary"
                  disabled={!docs.length || busy}
                  onClick={run}
                >
                  {busy ? (
                    <LoaderCircle className="spin" {...iconProps} />
                  ) : (
                    <SearchCheck {...iconProps} />
                  )}{" "}
                  {busy ? "Processing locally…" : "Review my documents"}
                </button>
                <span className="review-status">
                  <LockKeyhole size={12} aria-hidden="true" /> <OfflineStatus />
                </span>
              </div>
            </div>
          </fieldset>
          <section
            className="results"
            ref={resultsRef}
            aria-labelledby="results-title"
            aria-live="polite"
          >
            <div className="results-heading">
              <div>
                <h2 id="results-title">Results</h2>
                <p>
                  {findings
                    ? "Check the evidence, make changes, and run a fresh review."
                    : "A clearer picture, before you hit submit."}
                </p>
              </div>
              {findings && (
                <button
                  className="button secondary"
                  onClick={() => exportReport()}
                >
                  <Download {...iconProps} /> Export review
                </button>
              )}
            </div>
            {!findings ? (
              <div className="empty-results">
                <div className="empty-illustration">
                  <FileText size={38} strokeWidth={1.3} aria-hidden="true" />
                  <span>
                    <Check size={16} />
                  </span>
                </div>
                <div>
                  <h3>
                    {docs.length
                      ? "Ready when you are."
                      : "Your second pair of eyes."}
                  </h3>
                  <p>
                    {docs.length
                      ? "Choose your expected details, then review your documents."
                      : "Add your documents above. We’ll help you spot the easy-to-miss details."}
                  </p>
                </div>
                <div className="checks-preview">
                  <span>
                    <Check size={14} /> Contact details
                  </span>
                  <span>
                    <Check size={14} /> Unfinished text
                  </span>
                  <span>
                    <Check size={14} /> File requirements
                  </span>
                </div>
              </div>
            ) : (
              <>
                <div
                  className={`summary ${openFindings.length || incomplete ? "has-findings" : "clear"}`}
                >
                  <div className="summary-icon">
                    {openFindings.length || incomplete ? (
                      <ScanText size={27} />
                    ) : (
                      <CircleCheck size={27} />
                    )}
                  </div>
                  <div>
                    <h3>
                      {openFindings.length
                        ? `${openFindings.length} detail${openFindings.length === 1 ? "" : "s"} to look at.`
                        : incomplete
                          ? "Some contents still need manual review."
                          : findings.length
                            ? "All findings acknowledged."
                            : "No issues found in the checks run."}
                    </h3>
                    <p>
                      {incomplete
                        ? "At least one file or page could not be read. Its contents remain unchecked."
                        : "These checks support your review. They do not verify authenticity or guarantee acceptance."}
                    </p>
                  </div>
                  <span className="summary-count">
                    {docs.length} files reviewed
                  </span>
                </div>
                {(!expected.name ||
                  !expected.email ||
                  !expected.organization) && (
                  <p className="coverage-note">
                    Not checked:{" "}
                    {[
                      [!expected.name, "expected name"],
                      [!expected.email, "expected contact email"],
                      [!expected.organization, "target organization"],
                    ]
                      .filter(([show]) => show)
                      .map(([, label]) => label)
                      .join(", ")}
                    . Add details above to enable these checks.
                  </p>
                )}
                <div className="report-tiers" aria-label="Result totals">
                  <span>
                    <strong>
                      {
                        findings.filter((f) => f.severity === "attention")
                          .length
                      }
                    </strong>{" "}
                    Must fix
                  </span>
                  <span>
                    <strong>
                      {findings.filter((f) => f.severity === "review").length}
                    </strong>{" "}
                    Warnings
                  </span>
                  <span>
                    <strong>{extras.passed.length}</strong> Passed
                  </span>
                </div>
                <p className="coverage-note">
                  Must fix items are detected issues to address, not a
                  submission eligibility decision. Warnings require context;
                  passed counts cover only the listed checks.
                </p>
                <details className="report-coverage">
                  <summary>Passed checks and coverage</summary>
                  <h3>Passed checks</h3>
                  <ul>
                    {extras.passed.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                  <h3>Needs manual review or more information</h3>
                  <ul>
                    {extras.coverage.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                  <p>
                    Acknowledging a finding keeps it in the report and does not
                    turn it into a passed check.
                  </p>
                </details>
                <div className="filter-bar">
                  <div role="group" aria-label="Filter findings">
                    {[
                      ["all", "All findings"],
                      ["attention", "Must fix"],
                      ["review", "Warnings"],
                      ["open", "Open"],
                      ["acknowledged", "Acknowledged"],
                    ].map(([key, label]) => (
                      <button
                        key={key}
                        aria-pressed={filter === key}
                        onClick={() => setFilter(key)}
                        className={filter === key ? "selected" : ""}
                      >
                        {label}{" "}
                        <span>
                          {key === "all"
                            ? findings.length
                            : key === "open"
                              ? openFindings.length
                              : key === "attention" || key === "review"
                                ? findings.filter((f) => f.severity === key)
                                    .length
                                : ack.length}
                        </span>
                      </button>
                    ))}
                  </div>
                  <button
                    className="text-button"
                    onClick={() => exportReport(true)}
                  >
                    <Download size={14} aria-hidden="true" /> JSON report
                  </button>
                </div>
                <div className="findings-list">
                  {visible.length === 0 ? (
                    <div className="nothing-found">
                      <CircleCheck size={24} aria-hidden="true" />
                      <p>
                        {findings.length
                          ? "No findings in this view."
                          : "The files match the checks you requested. Give them a final visual review."}
                      </p>
                    </div>
                  ) : (
                    visible.map((f) => (
                      <article
                        className={`finding ${ack.includes(f.id) ? "acknowledged" : ""}`}
                        key={f.id}
                      >
                        <div className={`finding-icon ${f.severity}`}>
                          {ack.includes(f.id) ? (
                            <Check size={19} />
                          ) : (
                            <TriangleAlert size={19} />
                          )}
                        </div>
                        <div className="finding-body">
                          <div className="finding-top">
                            <h3>{f.title}</h3>
                            <span className={`severity ${f.severity}`}>
                              {ack.includes(f.id)
                                ? "Acknowledged"
                                : f.severity === "attention"
                                  ? "Must fix"
                                  : "Warning"}
                            </span>
                          </div>
                          <p>{f.detail}</p>
                          {!!f.related?.length && (
                            <div className="cross-evidence">
                              {[
                                {
                                  docId: f.docId!,
                                  page: f.page || 1,
                                  quote: f.quote || "",
                                },
                                ...f.related,
                              ].map((item, i) => (
                                <div key={i}>
                                  <button
                                    className="text-button"
                                    onClick={() => evidence({ ...f, ...item })}
                                  >
                                    {
                                      docs.find((d) => d.id === item.docId)
                                        ?.name
                                    }{" "}
                                    · {item.page}
                                  </button>
                                  <blockquote>{item.quote}</blockquote>
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="finding-footer">
                            <button
                              className="evidence-link"
                              onClick={() => evidence(f)}
                            >
                              <FileText size={14} aria-hidden="true" />
                              {docs.find((d) => d.id === f.docId)?.name ||
                                "Your requirements"}
                              {f.page
                                ? ` · ${docs.find((d) => d.id === f.docId)?.name.endsWith(".pdf") ? "Page" : "Section"} ${f.page}`
                                : ""}
                              <ExternalLink size={12} aria-hidden="true" />
                            </button>
                            <button
                              className="text-button"
                              onClick={() =>
                                setAck((a) =>
                                  a.includes(f.id)
                                    ? a.filter((id) => id !== f.id)
                                    : [...a, f.id],
                                )
                              }
                            >
                              {ack.includes(f.id)
                                ? "Reopen finding"
                                : "Mark as checked"}
                            </button>
                          </div>
                        </div>
                      </article>
                    ))
                  )}
                </div>
                <SubmissionBundle
                  docs={docs}
                  name={expected.name}
                  busy={busy}
                  onExport={(clean) => void exportBundle(clean)}
                />
                <div className="demo-actions">
                  <span>Using the example?</span>
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() => void loadSample(true)}
                  >
                    <RotateCcw size={14} aria-hidden="true" /> Load corrected
                    example
                  </button>
                  <a
                    className="text-button"
                    href="/samples/sample-resume.pdf"
                    download
                  >
                    Download a sample PDF
                  </a>
                </div>
              </>
            )}
          </section>
          <footer className="page-footer">
            <span>
              <ShieldCheck size={15} aria-hidden="true" /> Private by design.
              Helpful by nature.
            </span>
            <button className="text-button" onClick={() => setDialog("help")}>
              What LastLook checks
            </button>
          </footer>
        </main>
      </div>
      {ocrDoc && ocrFile && (
        <OcrReview
          key={ocrDoc.id}
          doc={ocrDoc}
          file={ocrFile}
          onClose={() => setOcrDoc(null)}
          onApply={(recognized, language) => {
            const updated = applyReviewedOcr(ocrDoc, recognized, language);
            originals.current.delete(ocrDoc.id);
            originals.current.set(updated.id, ocrFile);
            setDocs((current) =>
              current.map((d) => (d.id === ocrDoc.id ? updated : d)),
            );
            invalidate();
            setOcrDoc(null);
            setNotice(
              "Reviewed OCR text applied. Run a fresh document review. The original PDF is unchanged.",
            );
          }}
        />
      )}
      <Dialog.Root
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay" />
          <Dialog.Content
            className={`dialog-content ${dialog === "evidence" ? "evidence-dialog" : ""}`}
          >
            <Dialog.Close
              className="dialog-close icon-button"
              aria-label="Close dialog"
            >
              <X size={21} />
            </Dialog.Close>
            <Dialog.Title>
              {dialog === "privacy"
                ? "Your files stay on your device."
                : dialog === "help"
                  ? "A useful last look."
                  : dialog === "reset"
                    ? "Start a new review?"
                    : selectedDoc?.name || "Requirement evidence"}
            </Dialog.Title>
            <Dialog.Description>
              {dialog === "evidence"
                ? "View the original PDF page and its extracted text. Highlights show matching evidence where a unique location can be established."
                : dialog === "reset"
                  ? "This clears the current files, expected details and results from this workspace."
                  : "A few things to know about your review."}
            </Dialog.Description>
            {dialog === "privacy" && (
              <div className="dialog-prose">
                <h3>No document uploads</h3>
                <p>
                  PDF, DOCX and TXT files are read in your browser. There is no
                  document-processing server, cloud AI, analytics or tracking in
                  the app.
                </p>
                <h3>Nothing to remember to delete</h3>
                <p>
                  Original files, extracted text and expected details are kept
                  in this tab’s memory. OCR engine files are served by this app;
                  document contents are never sent for processing. Refreshing,
                  closing the tab or choosing New review clears them. Exported
                  reports are stored wherever you download them and can include
                  personal details.
                </p>
                <p>
                  Your light/dark theme preference is remembered in
                  localStorage. A service worker caches only the app, fonts,
                  workers, OCR models and synthetic samples for offline use.
                  Wait for Offline ready before disconnecting. Documents and
                  review details remain in tab memory and are never added to
                  that cache.
                </p>
                <h3>Local does not mean invisible</h3>
                <p>
                  Your browser, extensions and downloaded files are outside
                  LastLook’s control. The website host serves the app and may
                  keep ordinary access logs; document contents are not sent to
                  it.
                </p>
              </div>
            )}
            {dialog === "help" && (
              <div className="dialog-prose">
                <h3>Add, check, review</h3>
                <p>
                  Add up to 10 text-based PDFs, DOCX or TXT files. Check the
                  detected document types and suggested contact details, add a
                  target, and run the review. Open any finding to inspect its
                  source.
                </p>
                <h3>What gets checked</h3>
                <p>
                  Expected name presence, labeled contact email mismatches,
                  recipient and company-specific praise in cover letters, common
                  template placeholders, exact duplicate files, missing required
                  document types, and your file-size limit. Use the application
                  checklist to check your files against requirements you review
                  and apply.
                </p>
                <p>
                  Compare GPA, graduation and applicant contact fields between
                  two résumés, as well as résumé/transcript and
                  résumé/cover-letter pairs. Each pair is checked once. Findings
                  show both excerpts. Explicit labeled roll/student identifiers
                  are compared across all file types. Joining/application intent
                  is checked even in generic document types. Review recipient
                  leakage, figure/appendix references, Word comments and tracked
                  changes, embedded properties, filenames and local link hygiene
                  in the same report.
                </p>
                <p>
                  Student presets are editable starting points. After review,
                  export renamed copies and a checklist in a submission ZIP.
                  Optional property cleanup has limited coverage; it does not
                  resolve comments or revisions and may invalidate PDF
                  signatures.
                </p>
                <h3>Know the limits</h3>
                <p>
                  Use Read scanned text on a PDF to run local English or Hindi
                  OCR. Review and correct the text before using it. Pages
                  without readable text still require manual review. DOCX is
                  displayed as a single text section, not physical pages.
                  Initials, alternate emails and unusual formatting can produce
                  findings that are intentional.
                </p>
                <p>
                  LastLook does not authenticate documents, verify grades, check
                  live links, determine eligibility or guarantee acceptance.
                  Marking a finding as reviewed keeps it in the report. Any
                  input change clears old results so you can run a fresh review.
                </p>
              </div>
            )}
            {dialog === "reset" && (
              <div className="dialog-actions">
                <button
                  className="button secondary"
                  onClick={() => setDialog(null)}
                >
                  Keep this review
                </button>
                <button
                  className="button primary"
                  onClick={() => {
                    originals.current.clear();
                    setDocs([]);
                    setChecklist({ instructions: "", rules: [] });
                    setPreset("");
                    editedDetails.current.clear();
                    setExpected({ ...defaults });
                    invalidate();
                    setNotice("");
                    setDialog(null);
                  }}
                >
                  Clear and start fresh
                </button>
              </div>
            )}
            {dialog === "evidence" && (
              <div className="evidence-content">
                {selected && (
                  <div className="evidence-summary">
                    <strong>{selected.title}</strong>
                    <p>{selected.detail}</p>
                    {selected.quote && (
                      <blockquote>{selected.quote}</blockquote>
                    )}
                  </div>
                )}
                {selectedDoc ? (
                  selectedDoc.error ? (
                    <p role="alert">{selectedDoc.error}</p>
                  ) : selectedDoc.name.toLowerCase().endsWith(".pdf") &&
                    originals.current.has(selectedDoc.id) ? (
                    <PdfEvidence
                      key={`${selectedDoc.id}:${selected?.id || "file"}`}
                      doc={selectedDoc}
                      file={originals.current.get(selectedDoc.id)!}
                      finding={selected}
                    />
                  ) : (
                    selectedDoc.pages.map((page, i) => (
                      <section className="source-page" key={i}>
                        <h3>
                          {selectedDoc.name.endsWith(".pdf")
                            ? "Page"
                            : "Text section"}{" "}
                          {i + 1}
                        </h3>
                        <pre>
                          {page ||
                            "No readable text on this page. Open your original file for a visual review."}
                        </pre>
                      </section>
                    ))
                  )
                ) : (
                  <p>
                    This finding comes from the requirements or checklist you
                    set in the workspace. Review the instruction shown above.
                  </p>
                )}
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
