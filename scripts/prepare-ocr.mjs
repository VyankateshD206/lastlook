import { mkdir, readdir, copyFile } from "node:fs/promises";
const dir = "public/ocr";
await mkdir(`${dir}/core`, { recursive: true });
await mkdir(`${dir}/lang`, { recursive: true });
await copyFile(
  "node_modules/tesseract.js/dist/worker.min.js",
  `${dir}/worker.min.js`,
);
for (const file of await readdir("node_modules/tesseract.js-core"))
  if (file.endsWith(".wasm.js"))
    await copyFile(
      `node_modules/tesseract.js-core/${file}`,
      `${dir}/core/${file}`,
    );
for (const lang of ["eng", "hin"])
  await copyFile(
    `node_modules/@tesseract.js-data/${lang}/4.0.0/${lang}.traineddata.gz`,
    `${dir}/lang/${lang}.traineddata.gz`,
  );
console.log(
  "Prepared local OCR worker, cores and English/Hindi language packs.",
);
