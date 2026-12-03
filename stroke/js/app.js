/* ================================================
   STROKE NOTES — app.js
   Start-up: theme, the starter topics, and which screen to show.
   ================================================ */
(function (ST) {
  "use strict";
  const { store, ui } = ST;

  /* Theme is a per-device preference, so it lives in localStorage rather
     than with the notes. Wrapped: private windows can refuse storage. */
  const getTheme = () => { try { return localStorage.getItem("stroke.theme") || ""; } catch (e) { return ""; } };
  function applyTheme() {
    /* A host page (claude.ai) may set data-theme on <html>; that wins. */
    const pref = document.documentElement.getAttribute("data-theme") || getTheme();
    const dark = pref ? pref === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.body.classList.toggle("dark", dark);
    document.getElementById("darkIcon").textContent = dark ? "☀" : "☾";
  }

  document.addEventListener("click", (e) => {
    const act = e.target.closest("[data-act]");
    if (!act) return;
    const a = act.dataset.act;
    if (a === "theme") {
      const next = document.body.classList.contains("dark") ? "light" : "dark";
      try { localStorage.setItem("stroke.theme", next); } catch (err) { /* keep it for this visit */ }
      applyTheme();
    } else if (a === "export") ui.exportBackup();
    else if (a === "import") ui.importBackup();
    else if (a === "home") { ui.leaveEdit && ui.leaveEdit(); ui.showList(); }
  });

  async function start() {
    applyTheme();
    try {
      await store.ensureSeed();
    } catch (e) {
      document.getElementById("view").textContent =
        "This browser won't let the page store notes (private window, or storage blocked). " + e.message;
      return;
    }
    const m = location.hash.match(/^#topic\/(.+)$/);
    if (m) ui.openTopic(decodeURIComponent(m[1]));
    else ui.showList();
  }

  start();
})(window.ST);
