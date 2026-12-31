import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("saved theme loads when inline scripts are disallowed", async ({
  page,
}, testInfo) => {
  await page.route("http://127.0.0.1:5173/", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        "content-security-policy": "script-src 'self'; object-src 'none'",
      },
    });
  });
  await page.goto("/");
  const theme = testInfo.project.name === "light" ? "light" : "dark";
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(
    page.getByRole("button", {
      name: `Switch to ${theme === "dark" ? "light" : "dark"} theme`,
      exact: true,
    }),
  ).toBeVisible();
});
test("theme persists, syncs across tabs, and leaves document results intact", async ({
  page,
  context,
}, testInfo) => {
  const initial = testInfo.project.name === "light" ? "light" : "dark";
  const opposite = initial === "dark" ? "light" : "dark";
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", initial);
  await page.getByLabel("Choose documents", { exact: true }).setInputFiles({
    name: "resume.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Alex Morgan\nEmail: alex@example.com"),
  });
  await page
    .getByRole("button", { name: "Review my documents", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "No issues found in the checks run.",
      exact: true,
    }),
  ).toBeVisible();
  const other = await context.newPage();
  await other.goto("/");
  await expect(other.locator("html")).toHaveAttribute("data-theme", initial);
  await page
    .getByRole("button", { name: `Switch to ${opposite} theme`, exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", opposite);
  await expect(other.locator("html")).toHaveAttribute("data-theme", opposite);
  await expect(
    other.getByRole("button", {
      name: `Switch to ${initial} theme`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "No issues found in the checks run.",
      exact: true,
    }),
  ).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([
    "lastlook-theme",
  ]);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", opposite);
  await expect(
    page.getByRole("heading", {
      name: "Your second pair of eyes.",
      exact: true,
    }),
  ).toBeVisible();
  await other.close();
});
test("dark is the first-visit default and theme remains usable when storage is blocked", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Storage blocked");
      },
    }),
  );
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page
    .getByRole("button", { name: "Switch to light theme", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    "content",
    "#f7f9f8",
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
test("both palettes support responsive controls, keyboard focus and review dialogs", async ({
  page,
}, testInfo) => {
  const theme = testInfo.project.name === "light" ? "light" : "dark";
  await page.goto("/");
  const toggle = page.getByRole("button", {
    name: `Switch to ${theme === "dark" ? "light" : "dark"} theme`,
    exact: true,
  });
  await toggle.focus();
  expect(
    await toggle.evaluate((el) => getComputedStyle(el).outlineStyle),
  ).not.toBe("none");
  await page
    .getByRole("button", { name: "Try an example", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Review my documents", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "GPA differs across documents",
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
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    (document.activeElement as HTMLElement)?.blur();
  });
  await page.screenshot({
    path: `docs/theme-${theme}-desktop.png`,
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(toggle).toBeVisible();
  await page.screenshot({
    path: `docs/theme-${theme}-mobile.png`,
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Privacy & your files", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("theme preference");
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  expect(
    await page
      .getByRole("dialog")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe(theme === "dark" ? "rgb(28, 30, 32)" : "rgb(255, 255, 255)");
  await page.keyboard.press("Escape");
});
