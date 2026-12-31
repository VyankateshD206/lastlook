import { useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "lucide-react";
import { locateEvidence, overlapsEvidence } from "../lib/pdf-evidence";
import type { Doc, Finding } from "../lib/review";
pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
type Box = {
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  ascent: number;
};
export default function PdfEvidence({
  doc,
  file,
  finding,
}: {
  doc: Doc;
  file: File;
  finding: Finding | null;
}) {
  const [pdf, setPdf] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(
    Math.min(doc.pages.length, Math.max(1, finding?.page || 1)),
  );
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const canvas = useRef<HTMLCanvasElement>(null);
  const scrollPane = useRef<HTMLDivElement>(null);
  const [showHighlights, setShowHighlights] = useState(true);
  const [renderedPage, setRenderedPage] = useState(0);
  const isOcr = !!doc.ocr?.pages.includes(pageNumber);
  const selectedEvidence = !!finding?.quote && finding.page === pageNumber;
  useEffect(() => {
    let disposed = false;
    let task: pdfjs.PDFDocumentLoadingTask | undefined;
    setLoading(true);
    setError("");
    setPdf(null);
    void file
      .arrayBuffer()
      .then(async (data) => {
        if (disposed) return;
        task = pdfjs.getDocument({ data, useSystemFonts: true });
        task.onPassword = () => {
          void task?.destroy();
        };
        const loaded = await task.promise;
        if (!disposed) setPdf(loaded);
      })
      .catch(() => {
        if (!disposed) {
          setError(
            "The original PDF could not be displayed. The extracted text is still available below.",
          );
          setLoading(false);
        }
      });
    return () => {
      disposed = true;
      void task?.destroy();
    };
  }, [file]);
  useEffect(() => {
    if (!pdf) return;
    let disposed = false;
    let render: pdfjs.RenderTask | undefined;
    setLoading(true);
    setError("");
    setBoxes([]);
    setRenderedPage(0);
    void (async () => {
      const page = await pdf.getPage(pageNumber);
      if (disposed) return;
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(
        1.25 * zoom,
        Math.sqrt(4_000_000 / (base.width * base.height)),
      );
      const viewport = page.getViewport({ scale });
      const target = canvas.current;
      if (!target) return;
      const context = target.getContext("2d");
      if (!context) throw Error("Canvas unavailable");
      target.width = Math.ceil(viewport.width);
      target.height = Math.ceil(viewport.height);
      setDimensions({ width: viewport.width, height: viewport.height });
      render = page.render({
        canvas: target,
        canvasContext: context,
        viewport,
        background: "#fff",
      });
      await render.promise;
      if (disposed) return;
      const content = await page.getTextContent();
      if (disposed) return;
      const text = content.items
        .map((item) =>
          "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
        )
        .join("");
      const range =
        !isOcr && selectedEvidence
          ? locateEvidence(text, finding?.quote)
          : null;
      const highlights: Box[] = [];
      let offset = 0;
      for (const item of content.items) {
        if (!("str" in item)) continue;
        const end = offset + item.str.length;
        if (
          range &&
          item.str.trim() &&
          item.dir !== "ttb" &&
          overlapsEvidence(offset, end, range)
        ) {
          const transform = pdfjs.Util.transform(
            viewport.transform,
            item.transform,
          );
          const height = Math.hypot(transform[2], transform[3]);
          const style = content.styles[item.fontName];
          const ascent =
            style?.ascent ??
            (style?.descent !== undefined ? 1 + style.descent : 0.8);
          highlights.push({
            x: transform[4],
            y: transform[5],
            width: Math.abs(item.width * viewport.scale),
            height,
            angle: (Math.atan2(transform[1], transform[0]) * 180) / Math.PI,
            ascent,
          });
        }
        offset = end + 1;
      }
      if (!disposed) {
        setBoxes(highlights);
        setRenderedPage(pageNumber);
        setLoading(false);
      }
    })().catch((e) => {
      if (!disposed && e?.name !== "RenderingCancelledException") {
        setError(
          "This page could not be rendered. Read the extracted text below or inspect the original file.",
        );
        setLoading(false);
      }
    });
    return () => {
      disposed = true;
      render?.cancel();
    };
  }, [pdf, pageNumber, zoom, isOcr, selectedEvidence, finding?.quote]);
  useEffect(() => {
    const pane = scrollPane.current;
    if (!pane || renderedPage !== pageNumber) return;
    const highlight = pane.querySelector("rect");
    if (highlight) {
      const target = highlight.getBoundingClientRect();
      const frame = pane.getBoundingClientRect();
      pane.scrollTo({
        top: pane.scrollTop + target.top - frame.top - pane.clientHeight / 2,
        left: pane.scrollLeft + target.left - frame.left - 24,
      });
    } else {
      pane.scrollTo({ top: 0, left: 0 });
    }
  }, [boxes, renderedPage, pageNumber]);
  return (
    <section className="pdf-evidence" aria-label="Original PDF evidence">
      <div className="pdf-toolbar">
        <div className="pdf-page-controls">
          <button
            className="icon-button"
            aria-label="Previous PDF page"
            disabled={loading || pageNumber <= 1}
            onClick={() => setPageNumber((p) => p - 1)}
          >
            <ChevronLeft size={18} />
          </button>
          <label className="sr-only" htmlFor="evidence-page">
            PDF page
          </label>
          <select
            id="evidence-page"
            aria-label="PDF page"
            disabled={!pdf}
            value={pageNumber}
            onChange={(e) => setPageNumber(Number(e.target.value))}
          >
            {doc.pages.map((_, i) => (
              <option key={i} value={i + 1}>
                Page {i + 1} of {doc.pages.length}
              </option>
            ))}
          </select>
          <button
            className="icon-button"
            aria-label="Next PDF page"
            disabled={loading || pageNumber >= doc.pages.length}
            onClick={() => setPageNumber((p) => p + 1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="pdf-zoom-controls">
          <button
            className="icon-button"
            aria-label="Zoom out PDF"
            disabled={loading || zoom <= 0.75}
            onClick={() => setZoom((z) => Math.max(0.75, z - 0.25))}
          >
            <ZoomOut size={18} />
          </button>
          <span aria-label="PDF zoom">{Math.round(zoom * 100)}%</span>
          <button
            className="icon-button"
            aria-label="Zoom in PDF"
            disabled={loading || zoom >= 2}
            onClick={() => setZoom((z) => Math.min(2, z + 0.25))}
          >
            <ZoomIn size={18} />
          </button>
        </div>
      </div>
      {loading && (
        <p role="status" className="pdf-message">
          Rendering original page…
        </p>
      )}
      {error && (
        <p role="alert" className="pdf-message">
          {error}
        </p>
      )}
      <div
        ref={scrollPane}
        className="pdf-scroll"
        tabIndex={0}
        role="region"
        aria-label="Scrollable original PDF page"
      >
        <div
          className="pdf-sheet"
          style={{
            width: dimensions.width || "100%",
            height: dimensions.height || 200,
          }}
        >
          <canvas
            ref={canvas}
            aria-label={`Original PDF page ${pageNumber}`}
            role="img"
            style={{
              visibility: renderedPage === pageNumber ? "visible" : "hidden",
            }}
          />
          {showHighlights && renderedPage === pageNumber && (
            <svg
              className="pdf-highlight-layer"
              viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}
              aria-hidden="true"
            >
              {boxes.map((b, i) => (
                <rect
                  data-testid="pdf-evidence-highlight"
                  key={i}
                  x={0}
                  y={-b.height * b.ascent}
                  width={b.width}
                  height={b.height * 1.12}
                  transform={`translate(${b.x} ${b.y}) rotate(${b.angle})`}
                />
              ))}
            </svg>
          )}
        </div>
      </div>
      <div className="pdf-evidence-caption">
        {isOcr ? (
          <p>
            Original scan shown. OCR text was reviewed or edited by you; no
            exact-location highlight is assigned to it.
          </p>
        ) : selectedEvidence ? (
          <>
            <p>
              {boxes.length
                ? "Highlighted lines contain the selected evidence; boundaries are approximate."
                : "A unique location could not be established for this excerpt. No highlight is assigned."}
            </p>
            {!!boxes.length && (
              <button
                className="text-button"
                aria-pressed={showHighlights}
                onClick={() => setShowHighlights((value) => !value)}
              >
                {showHighlights ? "Hide highlights" : "Show highlights"}
              </button>
            )}
          </>
        ) : (
          <p>
            Original PDF layout. Select a finding to highlight its evidence on
            the relevant page.
          </p>
        )}
      </div>
      <details className="pdf-page-text" open={isOcr}>
        <summary>
          {isOcr ? "Reviewed OCR text" : "Extracted text"} for page {pageNumber}
        </summary>
        <pre>
          {doc.pages[pageNumber - 1] ||
            "No readable text on this page. Use Read scanned text or review the original image manually."}
        </pre>
      </details>
    </section>
  );
}
