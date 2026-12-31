import { test, expect } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import AxeBuilder from "@axe-core/playwright";
test("findings open the original PDF page with honest highlights, zoom and navigation", async ({
  page,
  context,
}) => {
  const external: string[] = [];
  context.on("request", (r) => {
    if (
      /^https?:/.test(r.url()) &&
      !r.url().startsWith("http://127.0.0.1:5173/")
    )
      external.push(r.url());
  });
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf
    .addPage([595, 842])
    .drawText("Opening page. No unfinished template text on this page.", {
      x: 45,
      y: 720,
      font,
      size: 16,
    });
  pdf
    .addPage([595, 842])
    .drawText("Dear [Company Name], I am applying for the internship.", {
      x: 45,
      y: 120,
      font,
      size: 16,
    });
  await page.goto("/");
  await page.getByLabel("Choose documents", { exact: true }).setInputFiles({
    name: "cover-letter.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  });
  await page
    .getByRole("button", { name: "Review my documents", exact: true })
    .click();
  await page
    .getByRole("button", { name: "cover-letter.pdf · Page 2", exact: true })
    .click();
  await expect(page.getByLabel("PDF page", { exact: true })).toHaveValue("2");
  await expect(
    page.getByRole("img", { name: "Original PDF page 2", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("pdf-evidence-highlight")).not.toHaveCount(0);
  expect(
    await page
      .locator(".pdf-sheet")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe("rgb(255, 255, 255)");
  expect(
    await page
      .locator(".pdf-sheet canvas")
      .evaluate((el) => getComputedStyle(el).filter),
  ).toBe("none");
  await expect(async () => {
    const visible = await page
      .getByTestId("pdf-evidence-highlight")
      .first()
      .evaluate((el) => {
        const box = el.getBoundingClientRect();
        const pane = el.closest(".pdf-scroll")!.getBoundingClientRect();
        return box.top >= pane.top && box.bottom <= pane.bottom;
      });
    expect(visible).toBe(true);
  }).toPass();
  await page
    .getByRole("button", { name: "Hide highlights", exact: true })
    .click();
  await expect(page.getByTestId("pdf-evidence-highlight")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Show highlights", exact: true })
    .click();
  await expect(page.getByTestId("pdf-evidence-highlight")).not.toHaveCount(0);
  await page.getByRole("button", { name: "Zoom in PDF", exact: true }).click();
  await expect(page.getByLabel("PDF zoom", { exact: true })).toHaveText("125%");
  await expect(page.getByTestId("pdf-evidence-highlight")).not.toHaveCount(0);
  await page
    .getByRole("button", { name: "Previous PDF page", exact: true })
    .click();
  await expect(page.getByLabel("PDF page", { exact: true })).toHaveValue("1");
  await expect(
    page.getByRole("img", { name: "Original PDF page 1", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("pdf-evidence-highlight")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Next PDF page", exact: true })
    .click();
  await expect(
    page.getByRole("img", { name: "Original PDF page 2", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("pdf-evidence-highlight")).not.toHaveCount(0);
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(result.violations).toEqual([]);
  await page
    .getByRole("dialog")
    .screenshot({ path: "docs/pdf-evidence-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("dialog")
    .screenshot({ path: "docs/pdf-evidence-mobile.png" });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  expect(external).toEqual([]);
});
