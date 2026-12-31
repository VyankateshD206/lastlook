import { test, expect } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import JSZip from "jszip";

test("offline cold workers, sample reload, private PDF/DOCX, evidence, ZIP and OCR work from static caches", async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await page.goto("/");
  await expect(page.getByTestId("offline-status")).toContainText(
    "Offline ready",
    { timeout: 30000 },
  );
  // Nothing has been parsed or recognized yet: all later worker loads are cold.
  const keys = () =>
    page.evaluate(async () =>
      (
        await Promise.all(
          (await caches.keys()).map(async (name) =>
            (await (await caches.open(name)).keys()).map((r) => r.url),
          ),
        )
      )
        .flat()
        .sort(),
    );
  const before = await keys();
  expect(before.some((url) => url.includes("document.worker"))).toBe(true);
  expect(
    before.some((url) => url.endsWith("/ocr/lang/hin.traineddata.gz")),
  ).toBe(true);
  await context.setOffline(true);
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf
    .addPage()
    .drawText(
      "Alex Morgan\nEmail: private-offline-987@example.com\nBuilt a Todo app in React",
      { x: 30, y: 700, size: 12, font },
    );
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Alex Morgan</w:t></w:r></w:p></w:body></w:document>',
  );
  await page.getByLabel("Choose documents", { exact: true }).setInputFiles([
    {
      name: "private-resume.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await pdf.save()),
    },
    {
      name: "private-notes.docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer: await zip.generateAsync({ type: "nodebuffer" }),
    },
  ]);
  await expect(page.locator(".file-row")).toHaveCount(2);
  await expect(page.locator(".file-list")).not.toContainText(
    "Needs manual review",
  );
  await page
    .getByRole("button", { name: "Review my documents", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Contents could not be checked",
      exact: true,
    }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "private-resume.pdf", exact: true })
    .click();
  await expect(
    page.getByRole("img", { name: "Original PDF page 1", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.getByText("Export a submission bundle", { exact: true }).click();
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download submission ZIP", exact: true })
    .click();
  expect((await downloaded).suggestedFilename()).toBe(
    "lastlook-submission.zip",
  );
  expect(await keys()).toEqual(before);
  await page.reload();
  await expect(page.locator(".file-row")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Try an example", exact: true })
    .click();
  await expect(
    page.getByText("Synthetic example loaded.", { exact: false }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Review my documents", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "An unfinished placeholder remains",
      exact: true,
    }),
  ).toBeVisible();
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1400;
    canvas.height = 400;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "white";
    c.fillRect(0, 0, 1400, 400);
    c.fillStyle = "black";
    c.font = "48px Arial";
    c.fillText("Alex Morgan", 80, 140);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const scan = await PDFDocument.create();
  const img = await scan.embedPng(Buffer.from(png, "base64"));
  scan
    .addPage([700, 200])
    .drawImage(img, { x: 0, y: 0, width: 700, height: 200 });
  await page.getByLabel("Choose documents", { exact: true }).setInputFiles({
    name: "offline-scan.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await scan.save()),
  });
  await page
    .getByRole("button", {
      name: "Read scanned text in offline-scan.pdf",
      exact: true,
    })
    .click();
  await page
    .getByLabel("OCR language", { exact: true })
    .selectOption("eng+hin");
  await page
    .getByRole("button", { name: "Read selected pages", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", {
      name: "Extracted text for page 1",
      exact: true,
    }),
  ).toHaveValue(/Alex Morgan/, { timeout: 90000 });
  expect(await keys()).toEqual(before);
});
