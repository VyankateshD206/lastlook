import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
test("real PDFs: find mistakes, inspect sources, acknowledge, export, invalidate and recheck corrected files", async ({
  page,
}) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (
      !r.url().startsWith("http://127.0.0.1:5173") &&
      !r.url().startsWith("data:") &&
      !r.url().startsWith("blob:")
    )
      external.push(r.url());
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(
    page.getByText("Synthetic example loaded.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Review my documents" }).click();
  await expect(
    page.getByRole("heading", { name: "An unfinished placeholder remains" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Your expected name was not found" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "cover-letter.pdf · Page 1" })
    .first()
    .click();
  await expect(page.getByRole("dialog")).toContainText("[Company Name]");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page
    .getByRole("button", { name: "I’ve reviewed this", exact: true })
    .first()
    .click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export review" }).click();
  expect((await download).suggestedFilename()).toBe("lastlook-review.txt");
  await page.getByPlaceholder("e.g. Alex Morgan").fill("Someone Else");
  await expect(
    page.getByRole("heading", { name: "Ready when you are." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Review my documents" }).click();
  await page.getByRole("button", { name: "Load corrected example" }).click();
  await expect(
    page.getByText("Corrected synthetic files loaded.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Review my documents" }).click();
  await expect(
    page.getByRole("heading", { name: "No issues found in the checks run." }),
  ).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    (document.activeElement as HTMLElement)?.blur();
  });
  await page.screenshot({ path: "docs/review-desktop.png", fullPage: true });
  expect(external).toEqual([]);
});
test("corrupt and scanned files never receive an all-clear", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Choose documents", { exact: true }).setInputFiles({
    name: "resume.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("not a PDF"),
  });
  await page.getByRole("button", { name: "Review my documents" }).click();
  await expect(
    page.getByRole("heading", { name: "Contents could not be checked" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Remove resume.pdf" }).click();
  const scan = await PDFDocument.create();
  scan.addPage();
  await page.getByLabel("Choose documents", { exact: true }).setInputFiles({
    name: "resume.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await scan.save()),
  });
  await page.getByRole("button", { name: "Review my documents" }).click();
  await expect(
    page.getByRole("heading", { name: "No readable text was found" }),
  ).toBeVisible();
});
test("DOCX extraction and duplicate detection use actual file bytes", async ({
  page,
}) => {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Alex Morgan TODO</w:t></w:r></w:p></w:body></w:document>',
  );
  const buffer = await zip.generateAsync({ type: "nodebuffer" });
  await page.goto("/");
  await page.getByLabel("Choose documents", { exact: true }).setInputFiles([
    {
      name: "resume.docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer,
    },
    {
      name: "copy.docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer,
    },
  ]);
  await page.getByRole("button", { name: "Review my documents" }).click();
  await expect(
    page.getByRole("heading", { name: "The same file appears twice" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "An unfinished placeholder remains" }),
  ).toHaveCount(2);
});
test("keyboard dialog, accessibility and small-screen layout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  await page.getByRole("button", { name: "Privacy & your files" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "docs/workspace-mobile.png", fullPage: true });
});

test("review findings meet accessibility checks and requirements remain editable", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(
    page.getByText("Synthetic example loaded.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Review my documents" }).click();
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(result.violations).toEqual([]);
  await page.getByRole("button", { name: "New review" }).click();
  await page.getByRole("button", { name: "Clear and start fresh" }).click();
  await expect(
    page.getByRole("heading", { name: "Your second pair of eyes." }),
  ).toBeVisible();
});

test("local source comparison shows evidence, exports scope, and invalidates when reference changes", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Choose documents", { exact: true }).setInputFiles({
    name: "essay.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "These eight words form a complete matching sentence today. As an AI language model, this is a demonstration quote.",
    ),
  });
  await page
    .getByLabel("Reference text", { exact: true })
    .fill("These eight words form a complete matching sentence today.");
  await page
    .getByRole("button", { name: "Compare sources & review writing" })
    .click();
  await expect(
    page.getByText("AI authorship: not determined.", { exact: true }),
  ).toBeVisible();
  await page
    .getByText("matching passage (up to 30 displayed)", { exact: false })
    .click();
  await expect(
    page.getByText(
      "These eight words form a complete matching sentence today",
      { exact: true },
    ),
  ).toHaveCount(2);
  const report = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export comparison", exact: true })
    .click();
  expect((await report).suggestedFilename()).toBe(
    "lastlook-source-comparison.json",
  );
  await page
    .getByLabel("Reference text", { exact: true })
    .fill("Different reference text");
  await expect(
    page.getByRole("button", { name: "Export comparison", exact: true }),
  ).not.toBeVisible();
});

test("application instructions become confirmed rules with live word limits and missing attachments", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByLabel("Application instructions", { exact: true })
    .fill("Keep the original instructions while files load.");
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(
    page.getByText("Synthetic example loaded.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Application instructions", { exact: true }),
  ).toHaveValue("Keep the original instructions while files load.");
  await page.getByRole("button", { name: "Use example instructions" }).click();
  await page
    .getByRole("button", { name: "Build checklist", exact: true })
    .click();
  await expect(
    page.getByText("6 suggested checks to apply", { exact: true }),
  ).toBeVisible();
  await page
    .getByText("Edit or view source for requirement 4", { exact: true })
    .click();
  await page.getByLabel("Limit for requirement 4", { exact: true }).fill("5");
  await page
    .getByRole("button", { name: "Apply checklist", exact: true })
    .click();
  await expect(
    page.getByText("4 of 6 requirements passed", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("1 need attention · 1 not checked", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Complete manual requirement 6", exact: true })
    .click();
  await expect(
    page.getByText("5 of 6 requirements passed", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("I confirmed this interpretation", { exact: true }),
  ).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export checklist", exact: true })
    .click();
  expect((await download).suggestedFilename()).toBe(
    "lastlook-application-checklist.json",
  );
  await page.getByRole("button", { name: "Remove transcript.pdf" }).click();
  await expect(
    page.getByRole("button", {
      name: "Complete manual requirement 6",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(
    page.getByText("No file is assigned as Transcript.", { exact: true }),
  ).toBeVisible();
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(result.violations).toEqual([]);
  await page
    .getByText("Edit or view source for requirement 4", { exact: true })
    .click();
  await page
    .locator(".requirements-panel")
    .screenshot({ path: "docs/checklist-compact-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page
    .locator(".requirements-panel")
    .screenshot({ path: "docs/checklist-compact-mobile.png" });
  await page
    .getByText("Edit or view source for requirement 4", { exact: true })
    .click();
  await page.getByLabel("Limit for requirement 4", { exact: true }).fill("6");
  await expect(
    page.getByText("1 suggested check to apply", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Apply checklist", exact: true }),
  ).toBeEnabled();
});
