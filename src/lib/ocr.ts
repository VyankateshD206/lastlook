import * as pdfjs from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { createWorker, type Worker } from "tesseract.js";
pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
export type OcrPage = {
  index: number;
  text: string;
  confidence: number;
  preview: string;
};
export type OcrProgress = { message: string; percent: number };

function abortError() {
  return new DOMException("OCR cancelled.", "AbortError");
}
async function abortable<T>(
  promise: Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  if (signal.aborted) throw abortError();
  let cancel: () => void = () => {};
  const aborted = new Promise<never>((_, reject) => {
    cancel = () => reject(abortError());
    signal.addEventListener("abort", cancel, { once: true });
  });
  try {
    return await Promise.race([promise, aborted]);
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}
export async function recognizePdf(
  file: File,
  indices: number[],
  language: "eng" | "eng+hin",
  signal: AbortSignal,
  onProgress: (p: OcrProgress) => void,
): Promise<OcrPage[]> {
  if (file.size > 20 * 1024 * 1024 || !indices.length || indices.length > 10)
    throw Error("Use a PDF up to 20 MB and select up to 10 pages.");
  let worker: Worker | undefined;
  let activeRender: ReturnType<pdfjs.PDFPageProxy["render"]> | undefined;
  const task = pdfjs.getDocument({
    data: await file.arrayBuffer(),
    useSystemFonts: true,
  });
  task.onPassword = () => {
    void task.destroy();
  };
  const cancel = () => {
    activeRender?.cancel();
    if (worker) void worker.terminate();
    void task.destroy();
  };
  signal.addEventListener("abort", cancel, { once: true });
  const output: OcrPage[] = [];
  let complete = false;
  let current = 0;
  try {
    if (signal.aborted) throw abortError();
    const pdf = await abortable(task.promise, signal);
    if (pdf.numPages > 40 || indices.some((i) => i < 0 || i >= pdf.numPages))
      throw Error("The selected pages are outside the supported PDF range.");
    onProgress({
      message: "Loading local OCR engine and language files…",
      percent: 0,
    });
    const origin = location.origin;
    const pending = createWorker(language, 1, {
      workerPath: `${origin}/ocr/worker.min.js`,
      corePath: `${origin}/ocr/core`,
      langPath: `${origin}/ocr/lang`,
      workerBlobURL: false,
      cacheMethod: "none",
      logger: (m) => {
        if (!signal.aborted)
          onProgress({
            message:
              m.status === "recognizing text"
                ? `Reading page ${indices[current] + 1}…`
                : "Preparing local OCR…",
            percent:
              m.status === "recognizing text"
                ? Math.round((100 * (current + m.progress)) / indices.length)
                : 0,
          });
      },
    });
    void pending.then(
      (w) => {
        if (signal.aborted) void w.terminate();
      },
      () => {},
    );
    worker = await abortable(pending, signal);
    for (current = 0; current < indices.length; current++) {
      signal.throwIfAborted();
      const page = await abortable(pdf.getPage(indices[current] + 1), signal);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(
        2.5,
        Math.sqrt(4_000_000 / (base.width * base.height)),
      );
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      try {
        const context = canvas.getContext("2d");
        if (!context)
          throw Error("Your browser could not create an image for OCR.");
        activeRender = page.render({
          canvas,
          canvasContext: context,
          viewport,
          background: "#ffffff",
        });
        await abortable(activeRender.promise, signal);
        activeRender = undefined;
        onProgress({
          message: `Reading page ${indices[current] + 1}…`,
          percent: Math.round((current / indices.length) * 100),
        });
        const { data } = await abortable(worker.recognize(canvas), signal);
        output.push({
          index: indices[current],
          text: data.text,
          confidence: data.confidence,
          preview: canvas.toDataURL("image/jpeg", 0.8),
        });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    }
    complete = true;
    onProgress({ message: "Ready for your review.", percent: 100 });
    return output;
  } catch (error) {
    if (signal.aborted) throw abortError();
    throw error instanceof Error
      ? error
      : Error("OCR could not read this PDF. Try a clearer, unencrypted scan.");
  } finally {
    signal.removeEventListener("abort", cancel);
    await task.destroy().catch(() => {});
    if (worker) await worker.terminate().catch(() => {});
    if (!complete) output.length = 0;
  }
}
