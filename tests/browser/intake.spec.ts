import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const file = (name: string, text: string) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from(text),
});
const resume =
  "Asha Rao\nasha@example.com | +91 98765 43210\nEducation\nIIT Jodhpur\nCPI: 9.1\nProjects\nBuilt a Todo app in React";

test("drop-and-go detects generic files, suggests contacts, and catches wrong-company praise", async ({
  page,
}) => {
  await page.goto("/");
  const upload = page.locator(".dropzone");
  expect((await upload.boundingBox())!.y).toBeLessThan(320);
  await expect(page.locator(".advanced-setup")).not.toHaveAttribute("open", "");
  await page
    .getByLabel("Choose documents", { exact: true })
    .setInputFiles([
      file("document-one.txt", resume),
      file(
        "document-two.txt",
        "Asha Rao\nasha@example.com | 9123456789\nDear Hiring Manager,\nI admire Microsoft's commitment to accessible technology.\nI am applying to Google.\nSincerely, Asha Rao",
      ),
      file(
        "document-three.txt",
        "Asha Rao\nAcademic Transcript\nCPI: 8.1\nCourse code: CS101\nCredits earned: 20",
      ),
    ]);
  await expect(
    page.getByLabel("Document type for document-one.txt"),
  ).toHaveValue("resume");
  await expect(
    page.getByLabel("Document type for document-two.txt"),
  ).toHaveValue("cover-letter");
  await expect(
    page.getByLabel("Document type for document-three.txt"),
  ).toHaveValue("transcript");
  await expect(page.getByPlaceholder("e.g. Alex Morgan")).toHaveValue(
    "Asha Rao",
  );
  await expect(page.getByPlaceholder("e.g. alex@example.com")).toHaveValue(
    "asha@example.com",
  );
  await page.getByPlaceholder("e.g. Northstar Labs").fill("Google");
  await page
    .getByRole("button", { name: "Review my documents", exact: true })
    .click();
  for (const name of [
    "A recipient differs from your target",
    "Phone number differs across documents",
    "GPA differs across documents",
  ])
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "An unfinished placeholder remains" }),
  ).toHaveCount(0);
  const company = page.locator(".finding").filter({
    has: page.getByRole("heading", {
      name: "A recipient differs from your target",
      exact: true,
    }),
  });
  await company
    .getByRole("button", { name: "document-two.txt · Section 1", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Microsoft's commitment",
  );
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
});

test("manual contact edits survive later files; ambiguous resume details remain blank", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByLabel("Choose documents", { exact: true });
  await input.setInputFiles(file("document.txt", resume));
  await expect(page.getByPlaceholder("e.g. Alex Morgan")).toHaveValue(
    "Asha Rao",
  );
  await page.getByPlaceholder("e.g. Alex Morgan").fill("Asha R. Rao");
  await page.getByPlaceholder("e.g. alex@example.com").fill("");
  await input.setInputFiles(
    file(
      "second.txt",
      "Alex Morgan\nalex@example.com\nEducation\nUniversity\nSkills\nReact",
    ),
  );
  await expect(page.getByPlaceholder("e.g. Alex Morgan")).toHaveValue(
    "Asha R. Rao",
  );
  await expect(page.getByPlaceholder("e.g. alex@example.com")).toHaveValue("");
  await page.reload();
  await input.setInputFiles([
    file("one.txt", resume),
    file(
      "two.txt",
      "Alex Morgan\nalex@example.com\nEducation\nUniversity\nSkills\nReact",
    ),
  ]);
  await expect(page.locator(".file-row")).toHaveCount(2);
  await expect(page.getByPlaceholder("e.g. Alex Morgan")).toHaveValue("");
  await expect(page.getByPlaceholder("e.g. alex@example.com")).toHaveValue("");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".advanced-setup > summary").click();
  await expect(page.getByLabel("Start with a student preset")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
