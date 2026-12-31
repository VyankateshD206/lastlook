import { test, expect } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import AxeBuilder from "@axe-core/playwright";
async function scan(page: import("@playwright/test").Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1400;
    canvas.height = 500;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "white";
    c.fillRect(0, 0, 1400, 500);
    c.fillStyle = "black";
    c.font = "48px Arial";
    c.fillText("Alex Morgan", 80, 140);
    c.fillText("Email: alex@example.com", 80, 250);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const pdf = await PDFDocument.create();
  const img = await pdf.embedPng(Buffer.from(data, "base64"));
  pdf
    .addPage([700, 250])
    .drawImage(img, { x: 0, y: 0, width: 700, height: 250 });
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf
    .addPage()
    .drawText(
      "This native text on the second page should remain completely unchanged.",
      { x: 30, y: 700, size: 12, font },
    );
  return Buffer.from(await pdf.save());
}
test("real local OCR, English/Hindi assets, text approval and stale-result invalidation", async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  const requests: { url: string; method: string }[] = [];
  context.on("request", (r) =>
    requests.push({ url: r.url(), method: r.method() }),
  );
  await page.goto("/");
  const buffer = await scan(page);
  await page
    .getByLabel("Choose documents", { exact: true })
    .setInputFiles({ name: "resume.pdf", mimeType: "application/pdf", buffer });
  await page
    .getByRole("button", { name: "Review my documents", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "A page has no readable text",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Read scanned text in resume.pdf",
      exact: true,
    })
    .click();
  await expect(page.getByLabel("Pages to read", { exact: true })).toHaveValue(
    "1",
  );
  await page
    .getByLabel("OCR language", { exact: true })
    .selectOption("eng+hin");
  await page
    .getByRole("button", { name: "Read selected pages", exact: true })
    .click();
  const text = page.getByRole("textbox", {
    name: "Extracted text for page 1",
    exact: true,
  });
  await expect(text).toBeVisible({ timeout: 90000 });
  await expect(text).toHaveValue(/Alex Morgan/);
  await expect(page.locator(".findings-list")).toContainText(
    "A page has no readable text",
  );
  await text.fill(
    "Alex Morgan\nEmail: alex@example.com\nUser reviewed this OCR extraction.",
  );
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(axe.violations).toEqual([]);
  expect(
    await page
      .getByRole("img", { name: "Scanned original, page 1", exact: true })
      .evaluate((el) => getComputedStyle(el).filter),
  ).toBe("none");
  await page.getByRole("dialog").screenshot({ path: "docs/ocr-review.png" });
  await page
    .getByRole("button", { name: "Use reviewed text", exact: true })
    .click();
  await expect(
    page.getByText("OCR text reviewed by you · original PDF unchanged", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Ready when you are.", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Review my documents", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "No issues found in the checks run.",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "resume.pdf", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "User reviewed this OCR extraction.",
  );
  await expect(
    page.getByText(
      "Original scan shown. OCR text was reviewed or edited by you; no exact-location highlight is assigned to it.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.getByTestId("pdf-evidence-highlight")).toHaveCount(0);
  await page.getByLabel("PDF page", { exact: true }).selectOption("2");
  await expect(page.getByRole("dialog")).toContainText(
    "This native text on the second page should remain completely unchanged.",
  );
  expect(
    requests.filter(
      (r) =>
        /^https?:/.test(r.url) && !r.url.startsWith("http://127.0.0.1:5173/"),
    ),
  ).toEqual([]);
  expect(requests.filter((r) => r.method !== "GET")).toEqual([]);
  expect(
    requests.some((r) => r.url.includes("/ocr/lang/eng.traineddata.gz")),
  ).toBe(true);
  expect(
    requests.some((r) => r.url.includes("/ocr/lang/hin.traineddata.gz")),
  ).toBe(true);
});
test("OCR cancellation and bad page selection leave the original extraction unchanged", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Choose documents", { exact: true }).setInputFiles({
    name: "resume.pdf",
    mimeType: "application/pdf",
    buffer: await scan(page),
  });
  await page
    .getByRole("button", {
      name: "Read scanned text in resume.pdf",
      exact: true,
    })
    .click();
  await page.getByLabel("Pages to read", { exact: true }).fill("99");
  await page
    .getByRole("button", { name: "Read selected pages", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Choose pages between");
  await page.getByLabel("Pages to read", { exact: true }).fill("1");
  await page
    .getByRole("button", { name: "Read selected pages", exact: true })
    .click();
  await page.getByRole("button", { name: "Cancel OCR", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("OCR cancelled");
  await page.getByRole("button", { name: "Close OCR", exact: true }).click();
  await page
    .getByRole("button", { name: "Review my documents", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "A page has no readable text",
      exact: true,
    }),
  ).toBeVisible();
});
