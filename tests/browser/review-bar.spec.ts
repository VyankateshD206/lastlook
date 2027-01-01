import { test, expect } from "@playwright/test";

test("compact uploads keep adding files; desktop Review stays inline and mobile Review stays pinned", async ({
  page,
}) => {
  await page.goto("/");
  const upload = page.locator(".dropzone");
  expect((await upload.boundingBox())!.height).toBeGreaterThan(180);
  const review = page.getByRole("button", {
    name: "Review my documents",
    exact: true,
  });
  await expect(review).toBeDisabled();
  await page.getByLabel("Choose documents", { exact: true }).setInputFiles({
    name: "resume.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Alex Morgan\nEmail: alex@example.com"),
  });
  await expect(
    page.getByRole("button", { name: "Add more files", exact: true }),
  ).toBeVisible();
  expect((await upload.boundingBox())!.height).toBeLessThanOrEqual(56);
  await expect(
    page.getByRole("heading", { name: "Drop your files here", exact: true }),
  ).toHaveCount(0);
  const chooser = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Add more files", exact: true })
    .click();
  await (
    await chooser
  ).setFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Alex Morgan"),
  });
  await expect(page.locator(".file-row")).toHaveCount(2);
  const dropped = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(
      new File(["Alex Morgan"], "extra.txt", { type: "text/plain" }),
    );
    return data;
  });
  await upload.dispatchEvent("drop", { dataTransfer: dropped });
  await expect(page.locator(".file-row")).toHaveCount(3);
  for (const width of [1280, 1024, 820, 390]) {
    await page.setViewportSize({ width, height: 844 });
    if (width > 700) {
      const bar = page.locator(".review-action");
      expect(await bar.evaluate((el) => getComputedStyle(el).position)).toBe(
        "static",
      );
      await page.evaluate(() => scrollTo(0, 0));
      const before = await bar.evaluate(
        (el) => el.getBoundingClientRect().top + scrollY,
      );
      const advanced = (await page.locator(".advanced-setup").boundingBox())!;
      const inline = (await bar.boundingBox())!;
      const results = (await page.locator(".results").boundingBox())!;
      expect(inline.y).toBeGreaterThanOrEqual(advanced.y + advanced.height);
      expect(results.y).toBeGreaterThanOrEqual(inline.y + inline.height);
      await page.evaluate(() =>
        scrollTo(0, document.documentElement.scrollHeight),
      );
      expect(
        await bar.evaluate((el) => el.getBoundingClientRect().top + scrollY),
      ).toBeCloseTo(before, 0);
      continue;
    }
    expect(
      await page
        .locator(".review-action")
        .evaluate((el) => getComputedStyle(el).position),
    ).toBe("fixed");
    for (const scroll of [0, 0.5, 1]) {
      await page.evaluate(
        (fraction) =>
          scrollTo(0, document.documentElement.scrollHeight * fraction),
        scroll,
      );
      const button = (await review.boundingBox())!;
      expect(button.y).toBeGreaterThan(0);
      expect(button.y + button.height).toBeLessThanOrEqual(844);
      expect(
        await page.evaluate(
          ({ x, y }) =>
            document
              .elementFromPoint(x, y)
              ?.closest("button")
              ?.textContent?.includes("Review my documents"),
          { x: button.x + button.width / 2, y: button.y + button.height / 2 },
        ),
      ).toBe(true);
    }
    const footer = (await page.locator(".page-footer").boundingBox())!;
    const bar = (await page.locator(".review-action").boundingBox())!;
    expect(footer.y + footer.height).toBeLessThanOrEqual(bar.y);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await review.click();
  await expect(
    page.getByRole("heading", { name: "Results", exact: true }),
  ).toBeVisible();
  const button = (await review.boundingBox())!;
  await page.getByRole("button", { name: "resume.txt", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(
    await page.evaluate(
      ({ x, y }) =>
        !!document.elementFromPoint(x, y)?.closest(".review-action"),
      { x: button.x + 10, y: button.y + 10 },
    ),
  ).toBe(false);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.evaluate(() => {
    (document.activeElement as HTMLElement)?.blur();
    scrollTo(0, 0);
  });
  await page.screenshot({ path: "docs/compact-upload-review-mobile.png" });
  await page
    .getByRole("button", { name: "Remove resume.txt", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Remove notes.txt", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Remove extra.txt", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Add more files", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Drop your files here", exact: true }),
  ).toBeVisible();
  await expect(review).toBeDisabled();
});
