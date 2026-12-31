import { parseOcrPages } from "../lib/ocr-policy";
import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ScanText, X } from "lucide-react";
import { recognizePdf, type OcrPage, type OcrProgress } from "../lib/ocr";
import type { Doc } from "../lib/review";
export default function OcrReview({
  doc,
  file,
  onClose,
  onApply,
}: {
  doc: Doc;
  file: File;
  onClose: () => void;
  onApply: (pages: OcrPage[], language: string) => void;
}) {
  const initial = doc.pages
    .map((text, i) => (text.trim().length < 40 ? i + 1 : 0))
    .filter(Boolean)
    .slice(0, 10);
  const [selection, setSelection] = useState(
    (initial.length ? initial : [1]).join(","),
  );
  const [language, setLanguage] = useState<"eng" | "eng+hin">("eng");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<OcrProgress>({
    message: "",
    percent: 0,
  });
  const [pages, setPages] = useState<OcrPage[]>([]);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  function cancel() {
    controller.current?.abort();
  }
  function close() {
    cancel();
    onClose();
  }
  async function start() {
    setError("");
    setPages([]);
    let indices: number[];
    try {
      indices = parseOcrPages(selection, doc.pages.length);
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setProgress({ message: "Opening selected PDF pages…", percent: 0 });
    try {
      const result = await recognizePdf(
        file,
        indices,
        language,
        abort.signal,
        setProgress,
      );
      if (!abort.signal.aborted) setPages(result);
    } catch (e) {
      setError(
        abort.signal.aborted
          ? "OCR cancelled. Your original extraction is unchanged."
          : (e as Error).message,
      );
    } finally {
      if (controller.current === abort) {
        controller.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content ocr-dialog">
          <Dialog.Title>Read scanned text</Dialog.Title>
          <Dialog.Description>
            OCR for {doc.name}. Processing stays on this device. Review the text
            against the page images before using it.
          </Dialog.Description>
          <Dialog.Close
            className="dialog-close icon-button"
            aria-label="Close OCR"
          >
            <X size={21} />
          </Dialog.Close>
          <div className="ocr-settings">
            <label>
              Pages to read
              <input
                aria-label="Pages to read"
                value={selection}
                disabled={busy}
                onChange={(e) => {
                  setSelection(e.target.value);
                  setPages([]);
                }}
                placeholder="1,3-5"
              />
            </label>
            <label>
              Document language
              <select
                aria-label="OCR language"
                value={language}
                disabled={busy}
                onChange={(e) => {
                  setLanguage(e.target.value as "eng" | "eng+hin");
                  setPages([]);
                }}
              >
                <option value="eng">English</option>
                <option value="eng+hin">English + Hindi</option>
              </select>
            </label>
          </div>
          <p className="ocr-note">
            Up to 10 pages per run. Engine and language files load from this app
            on first use; your PDF is never uploaded. Clear printed text works
            best. Handwriting and complex layouts may be misread.
          </p>
          <div className="ocr-actions">
            {busy ? (
              <button className="button secondary" onClick={cancel}>
                Cancel OCR
              </button>
            ) : (
              <button className="button primary" onClick={() => void start()}>
                <ScanText size={17} aria-hidden="true" />
                {pages.length ? "Read pages again" : "Read selected pages"}
              </button>
            )}
          </div>
          {busy && (
            <div className="ocr-progress" role="status">
              <p>{progress.message}</p>
              <progress
                aria-label="OCR progress"
                value={progress.percent}
                max={100}
              />
            </div>
          )}
          {error && (
            <p className="ocr-error" role="alert">
              {error}
            </p>
          )}
          {!!pages.length && !busy && (
            <>
              <p className="ocr-review-intro">
                Check names, numbers and email addresses carefully. Correct the
                text below; the original PDF will stay unchanged.
              </p>
              <div className="ocr-pages">
                {pages.map((p) => (
                  <section className="ocr-page" key={p.index}>
                    <h3>
                      Page {p.index + 1}
                      {p.confidence < 70 ? " — recognition uncertain" : ""}
                    </h3>
                    <div className="ocr-comparison">
                      <img
                        src={p.preview}
                        alt={`Scanned original, page ${p.index + 1}`}
                      />
                      <label>
                        Review extracted text
                        <textarea
                          aria-label={`Extracted text for page ${p.index + 1}`}
                          rows={12}
                          value={p.text}
                          onChange={(e) =>
                            setPages((current) =>
                              current.map((item) =>
                                item.index === p.index
                                  ? { ...item, text: e.target.value }
                                  : item,
                              ),
                            )
                          }
                        />
                      </label>
                    </div>
                    {!p.text.trim() && (
                      <p className="ocr-error">
                        No readable text on this page. It will remain unchecked
                        unless you enter text after reviewing the image.
                      </p>
                    )}
                  </section>
                ))}
              </div>
              <div className="ocr-apply">
                <button className="button secondary" onClick={close}>
                  Discard OCR
                </button>
                <button
                  className="button primary"
                  onClick={() => onApply(pages, language)}
                >
                  Use reviewed text
                </button>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
