export type Theme = "dark" | "light";
export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? "#141617" : "#f7f9f8");
}
export function saveTheme(theme: Theme) {
  applyTheme(theme);
  try {
    localStorage.setItem("lastlook-theme", theme);
  } catch {
    /* A blocked preference store must not block the review. */
  }
}
