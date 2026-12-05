// Sets the theme class before the first paint, so a dark theme does not start with a light page.
// It is a file, not an inline script, because the Content-Security-Policy permits only 'self'.
(function () {
  try {
    var theme = localStorage.getItem("theme");
    var dark =
      theme === "dark" || (theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.add(dark ? "dark" : "light");
  } catch {
    // The page keeps the default theme if the storage is not available.
  }
})();
