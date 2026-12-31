/// <reference lib="webworker" />
import { parseFile } from "./parse-core";
import { preflight } from "./preflight";
import { buildBundle, type BundleInput } from "./bundle";
import type { Doc, Expectations } from "./review";
import type { Rule } from "./requirements";
self.onmessage = async (event) => {
  if (event.data?.lastlook !== true) return;
  try {
    const { kind, payload } = event.data;
    let value;
    if (kind === "parse") value = await parseFile(payload as File);
    else if (kind === "review") {
      const p = payload as {
        docs: Doc[];
        expected: Expectations;
        rules: Rule[];
      };
      value = preflight(p.docs, p.expected, p.rules);
    } else if (kind === "bundle")
      value = await buildBundle(payload as BundleInput, (message) =>
        self.postMessage({ lastlook: true, progress: message }),
      );
    else throw Error("Unknown local processing task.");
    self.postMessage({ lastlook: true, ok: true, value });
  } catch (e) {
    self.postMessage({
      lastlook: true,
      ok: false,
      error:
        e instanceof Error ? e.message : "Local document processing failed.",
    });
  }
};
