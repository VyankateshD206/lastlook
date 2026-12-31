import { test, expect } from "@playwright/test";

test("generic joining intent, roll identifiers, job placeholders and scoped checklist requirements", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Choose documents", { exact: true }).setInputFiles([
    {
      name: "document.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "I want to join Microsoft. I found this through Google.\nRoll number: B23CS1003\n[Job Title]",
      ),
    },
    {
      name: "transcript.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Roll number: B23CS1004"),
    },
  ]);
  await page.getByPlaceholder("e.g. Northstar Labs").fill("Google");
  await page.locator(".advanced-setup > summary").click();
  await page
    .getByLabel("Application instructions", { exact: true })
    .fill(
      "Do not include a transcript.\nResume: maximum 1 page, cover letter: maximum 2 pages.\nCover letter: 250 words or fewer.",
    );
  await page
    .getByRole("button", { name: "Build checklist", exact: true })
    .click();
  const rows = page.locator(".compact-requirement");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText("Transcript not included");
  await expect(rows.nth(1)).toContainText("Résumé / CV: up to 1 PDF pages");
  await expect(rows.nth(2)).toContainText("Cover letter: up to 2 PDF pages");
  await expect(rows.nth(3)).toContainText("Cover letter: up to 250 words");
  await page
    .getByRole("button", { name: "Apply checklist", exact: true })
    .click();
  await expect(rows.nth(0)).toContainText("Needs attention");
  await page
    .getByRole("button", { name: "Review my documents", exact: true })
    .click();
  for (const name of [
    "A recipient differs from your target",
    "Roll / student number differs across documents",
    "An unfinished placeholder remains",
  ])
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
});
