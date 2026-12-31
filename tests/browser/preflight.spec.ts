import { test, expect } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
async function pdfFile(name: string, text: string, author?: string) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  text
    .split("\n")
    .forEach((line, i) =>
      page.drawText(line, { x: 40, y: 760 - i * 25, size: 12, font }),
    );
  if (author) pdf.setAuthor(author);
  return {
    name,
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  };
}
test("two résumés compare applicant contacts without requiring a cover letter", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByLabel("Choose documents", { exact: true })
    .setInputFiles([
      await pdfFile(
        "resume-first.pdf",
        "Alex Morgan\nEmail: alex@example.com\nPhone: 9876543210",
      ),
      await pdfFile(
        "resume-second.pdf",
        "Alex Morgan\nEmail: alternate@example.com\nPhone: 9123456789",
      ),
    ]);
  await page
    .getByRole("button", { name: "Review my documents", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Contact email differs across documents",
      exact: true,
    }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("heading", {
      name: "Phone number differs across documents",
      exact: true,
    }),
  ).toHaveCount(1);
  const finding = page.locator(".finding").filter({
    has: page.getByRole("heading", {
      name: "Contact email differs across documents",
      exact: true,
    }),
  });
  await expect(finding.locator(".cross-evidence")).toContainText(
    "alex@example.com",
  );
  await expect(finding.locator(".cross-evidence")).toContainText(
    "alternate@example.com",
  );
  await page.getByText("Passed checks and coverage", { exact: true }).click();
  await expect(page.locator(".report-coverage")).not.toContainText(
    "Cross-file contact comparison needs",
  );
});
test("cross-file evidence, hygiene and a real renamed ZIP stay local", async ({
  page,
  context,
}) => {
  const requests: { url: string; method: string }[] = [];
  context.on("request", (r) =>
    requests.push({ url: r.url(), method: r.method() }),
  );
  await page.goto("/");
  await page.getByLabel("Choose documents", { exact: true }).setInputFiles([
    await pdfFile(
      "Resume_Final_v4 (1).pdf",
      "Alex Morgan\nEmail: alex@example.com\nPhone: 9876543210\nGPA: 3.85/4\nExpected graduation: May 2027",
      "Internal Template Author",
    ),
    await pdfFile(
      "transcript.pdf",
      "Alex Morgan\nCumulative GPA: 3.79/4\nGraduation: June 2027",
    ),
    await pdfFile(
      "cover-letter.pdf",
      "Alex Morgan\nEmail: alternate@example.com\nPhone: 9123456789\nTo: Old University\nNew University",
    ),
    {
      name: "lab-report.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "Alex Morgan\nAs shown in Figure 3, current rises. See Appendix B.\nAppendix B: Calculations\nhttps://linkedin.com/in/your-handle",
      ),
    },
  ]);
  await expect(page.locator(".file-row")).toHaveCount(4);
  await page.getByPlaceholder("e.g. Alex Morgan").fill("Alex Morgan");
  await page.getByPlaceholder("e.g. Northstar Labs").fill("New University");
  await page
    .getByRole("button", { name: "Review my documents", exact: true })
    .click();
  for (const title of [
    "GPA differs across documents",
    "Graduation date differs across documents",
    "Contact email differs across documents",
    "Phone number differs across documents",
    "A recipient differs from your target",
    "No extracted caption found for Figure 3",
    "Review embedded document properties",
    "Filename may be a working copy",
    "A link looks like a placeholder",
  ])
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
  const finding = page.locator(".finding").filter({
    has: page.getByRole("heading", {
      name: "GPA differs across documents",
      exact: true,
    }),
  });
  await expect(finding.locator(".cross-evidence")).toContainText("3.85");
  await expect(finding.locator(".cross-evidence")).toContainText("3.79");
  await finding
    .getByRole("button", { name: "transcript.pdf · 1", exact: true })
    .click();
  await expect(
    page.getByRole("img", { name: "Original PDF page 1", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("pdf-evidence-highlight")).not.toHaveCount(0);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  const reportEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "JSON report", exact: true }).click();
  const report = JSON.parse(
    await readFile((await (await reportEvent).path())!, "utf8"),
  );
  expect(
    report.findings.find((f: { code: string }) => f.code === "cross-gpa")
      .related[0].docId,
  ).toBeTruthy();
  expect(report.passed.length).toBeGreaterThan(0);
  await page.getByText("Export a submission bundle", { exact: true }).click();
  await page
    .getByLabel("Remove supported document properties from copies", {
      exact: true,
    })
    .check();
  const zipEvent = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download submission ZIP", exact: true })
    .click();
  const download = await zipEvent;
  expect(download.suggestedFilename()).toBe("lastlook-submission.zip");
  const zip = await JSZip.loadAsync(await readFile((await download.path())!));
  const exported = await PDFDocument.load(
    await zip.file("documents/Alex_Morgan_Resume.pdf")!.async("uint8array"),
    { updateMetadata: false },
  );
  expect(exported.getAuthor()).toBeUndefined();
  expect(exported.getPageCount()).toBe(1);
  const manifest = JSON.parse(
    await zip.file("bundle-manifest.json")!.async("string"),
  );
  expect(manifest.files).toHaveLength(4);
  expect(manifest.note).toContain("not automatically rechecked");
  await expect(
    page.getByRole("heading", {
      name: "Review embedded document properties",
      exact: true,
    }),
  ).toBeVisible();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await finding.screenshot({ path: "docs/cross-document-evidence.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await finding.screenshot({ path: "docs/cross-document-mobile.png" });
  expect(
    requests.filter(
      (r) =>
        /^https?:/.test(r.url) && !r.url.startsWith("http://127.0.0.1:5173/"),
    ),
  ).toEqual([]);
  expect(requests.filter((r) => r.method !== "GET")).toEqual([]);
  expect(requests.some((r) => r.url.includes("document.worker"))).toBe(true);
});
test("presets populate editable requirements, report invalidates, and Word revision alerts survive property cleanup", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".advanced-setup > summary").click();
  await page
    .getByLabel("Start with a student preset", { exact: true })
    .selectOption("scholarship");
  await expect(page.getByLabel("Transcript", { exact: true })).toBeChecked();
  await expect(
    page.getByLabel("Other document", { exact: true }),
  ).toBeChecked();
  await expect(
    page.getByLabel("Application instructions", { exact: true }),
  ).toHaveValue(/financial documents/);
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Alex Morgan</w:t></w:r><w:ins><w:r><w:t>Revised wording</w:t></w:r></w:ins></w:p></w:body></w:document>',
  );
  zip.file(
    "word/comments.xml",
    '<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:comment w:id="0"><w:p><w:r><w:t>Check this</w:t></w:r></w:p></w:comment></w:comments>',
  );
  await page.getByLabel("Choose documents", { exact: true }).setInputFiles({
    name: "statement.docx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: await zip.generateAsync({ type: "nodebuffer" }),
  });
  await page
    .getByRole("button", { name: "Apply checklist", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Review my documents", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Word comments remain", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Tracked changes remain", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Missing transcript", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Start with a student preset", { exact: true })
    .selectOption("course");
  await expect(
    page.getByRole("heading", { name: "Ready when you are.", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Résumé / CV", { exact: true }),
  ).not.toBeChecked();
  const button = page.getByRole("button", {
    name: "Review my documents",
    exact: true,
  });
  const checklist = page.locator(".checklist-setup");
  expect(
    await checklist.evaluate(
      (el, buttonEl) =>
        !!(
          el.compareDocumentPosition(buttonEl as Node) &
          Node.DOCUMENT_POSITION_FOLLOWING
        ),
      await button.elementHandle(),
    ),
  ).toBe(true);
});
