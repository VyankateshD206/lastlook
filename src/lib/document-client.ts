export function documentJob<T>(
  kind: string,
  payload: unknown,
  onProgress?: (message: string) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("./document.worker.ts", import.meta.url),
      { type: "module" },
    );
    const timer = setTimeout(
      () => {
        worker.terminate();
        reject(
          Error("Local processing timed out. Try fewer or smaller files."),
        );
      },
      kind === "bundle" ? 120_000 : 60_000,
    );
    const done = () => {
      clearTimeout(timer);
      worker.terminate();
    };
    worker.onmessage = (event) => {
      if (event.data?.lastlook !== true) return;
      if (event.data.progress) {
        onProgress?.(event.data.progress);
        return;
      }
      done();
      if (event.data.ok) resolve(event.data.value as T);
      else reject(Error(event.data.error || "Local processing failed."));
    };
    worker.onerror = () => {
      done();
      reject(
        Error(
          "The local document worker could not load. Reload LastLook and try again.",
        ),
      );
    };
    worker.postMessage({ lastlook: true, kind, payload });
  });
}
