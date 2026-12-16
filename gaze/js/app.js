/* ================================================
   GAZE LAB — app.js
   Boot: tabs, theme, the service worker. Everything else is ui.js.
   ================================================ */
(function (GZ) {
  "use strict";

  const { load, save } = GZ.util;

  function applyTheme(dark) {
    document.documentElement.classList.toggle("dark", dark);
    const icon = document.getElementById("darkIcon");
    if (icon) icon.textContent = dark ? "☀" : "☾";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#15181d" : "#f7f5f0");
  }

  function boot() {
    const prefs = load();
    const dark = prefs.theme ? prefs.theme === "dark" :
      Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    applyTheme(dark);

    document.querySelectorAll(".tab").forEach((b) =>
      b.addEventListener("click", () => {
        GZ.ui.go(b.dataset.view);
      }));
    document.querySelector('[data-act="theme"]').addEventListener("click", () => {
      const next = !document.documentElement.classList.contains("dark");
      applyTheme(next);
      save({ theme: next ? "dark" : "light" });
    });

    const start = (location.hash || "").replace("#", "");
    GZ.ui.go(["examine", "learn", "technique", "localize", "cases"].includes(start) ? start : "examine");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window.GZ);
