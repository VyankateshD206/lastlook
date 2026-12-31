// Read only the display preference before app styles load. Never store document data.
(() => {
  let theme = "dark";
  try {
    if (localStorage.getItem("lastlook-theme") === "light") theme = "light";
  } catch {}
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]').content =
    theme === "dark" ? "#141617" : "#f7f9f8";
})();
