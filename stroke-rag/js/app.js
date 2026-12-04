/* ================================================
   STROKE LIBRARY — app.js
   The page: load a library, search it, read the passages.

   Every passage is outside text and is drawn with text nodes; highlights
   are ranges from engine.marks(), wrapped in <mark> elements one by one.
   There is no innerHTML anywhere in this file on purpose.
   ================================================ */
(function (SR) {
  "use strict";
  const E = SR.engine;
  const view = document.getElementById("view");

  const state = {
    view: "search",
    lib: null,
    index: null,
    query: "",
    topics: new Set(),
    recsOnly: false,
    source: "",
    open: new Set(),
  };

  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "text") node.textContent = v;
      else if (k === "class") node.className = v;
      else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
      else if (k === "value") node.value = v;
      else if (k === "checked") node.checked = Boolean(v);
      else node.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return node;
  }

  /* ---- loading ----------------------------------------------------- */
  function useLibrary(lib) {
    state.lib = lib;
    state.index = E.buildIndex(lib);
  }

  async function boot() {
    try {
      const saved = await SR.store.load();
      if (saved) useLibrary(saved);
    } catch (e) { /* private mode or no IndexedDB: the file picker still works */ }
    // Served from a local folder (python3 -m http.server), the ingester's
    // output can be picked up without choosing it.
    if (!state.lib && location.protocol.startsWith("http")) {
      try {
        const r = await fetch("private/library.json", { cache: "no-store" });
        if (r.ok) {
          const lib = SR.store.validate(await r.json());
          useLibrary(lib);
          SR.store.save(lib).catch(() => {});
        }
      } catch (e) { /* not there: ask for the file */ }
    }
    if (!state.lib) state.view = "load";
    render();
  }

  async function pickFile(file) {
    const status = document.getElementById("loadStatus");
    try {
      status.textContent = "Reading…";
      const lib = SR.store.validate(JSON.parse(await file.text()));
      useLibrary(lib);
      await SR.store.save(lib).catch(() => {
        status.textContent = "Loaded, but this browser would not keep it. You will need to load it again next time.";
      });
      state.view = "search";
      render();
    } catch (e) {
      status.textContent = e.message || "That file could not be read.";
    }
  }

  /* ---- drawing ------------------------------------------------------ */
  function highlighted(text, terms) {
    const frag = document.createDocumentFragment();
    let at = 0;
    for (const [a, b] of E.marks(text, terms)) {
      if (a > at) frag.append(text.slice(at, a));
      frag.append(el("mark", { text: text.slice(a, b) }));
      at = b;
    }
    frag.append(text.slice(at));
    return frag;
  }

  const KIND_LABEL = Object.fromEntries(E.KINDS.map((k) => [k.id, k.label]));

  function corClass(cor) {
    if (cor === "1") return "badge good";
    if (cor === "2a") return "badge info";
    if (cor === "2b") return "badge warn";
    return "badge bad";
  }

  function hitCard(h, terms) {
    const c = h.chunk, d = h.doc;
    const long = c.text.length > 600;
    const isOpen = state.open.has(c.id);
    const text = long && !isOpen ? c.text.slice(0, 600) + "…" : c.text;
    return el("article", { class: "card hit" + (c.kind === "rec" ? " is-rec" : "") },
      el("div", { class: "hit-head" },
        c.kind === "rec" ? el("span", { class: corClass(c.cor), text: `COR ${c.cor}` }) : null,
        c.kind === "rec" ? el("span", { class: "badge", text: `LOE ${c.loe}` }) : null,
        el("span", { class: "badge quiet", text: KIND_LABEL[d.kind] || d.kind }),
        d.year ? el("span", { class: "badge quiet", text: String(d.year) }) : null,
        d.supersededBy ? el("span", { class: "badge bad", text: `Superseded by the ${d.supersededBy}` }) : null),
      el("p", { class: "hit-text" }, highlighted(text, terms)),
      el("div", { class: "hit-foot" },
        el("span", { class: "muted", text: [d.short, c.section && `§${c.section}`].filter(Boolean).join(" · ") }),
        el("span", { class: "hit-acts" },
          long ? el("button", { class: "btn small", text: isOpen ? "Less" : "More", onclick: () => {
            isOpen ? state.open.delete(c.id) : state.open.add(c.id);
            drawResults();
          } }) : null,
          el("button", { class: "btn small", text: "Copy with citation", onclick: (ev) => copy(ev.currentTarget, `"${c.text}" (${E.cite(c, d)})`) }))));
  }

  async function copy(btn, text) {
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = "Copied";
    } catch (e) {
      btn.textContent = "Copy failed";
    }
    setTimeout(() => { btn.textContent = "Copy with citation"; }, 1500);
  }

  function drawResults() {
    const box = document.getElementById("results");
    if (!box) return;
    box.replaceChildren();
    if (!state.query.trim()) {
      box.append(el("p", { class: "muted pad", text: "Try: tenecteplase dose · BP after thrombectomy · DAPT minor stroke · anticoagulation after ICH · CVT" }));
      return;
    }
    const r = E.search(state.index, state.query, {
      limit: 30,
      topics: [...state.topics],
      recsOnly: state.recsOnly,
      sources: state.source === "" ? null : [Number(state.source)],
    });
    if (!r.hits.length) {
      box.append(el("p", { class: "muted pad", text: "Nothing in your sources matches. Try the words a guideline would use, or clear the filters." }));
      return;
    }
    box.append(el("p", { class: "muted small", text: `${r.hits.length} passages, best first` }));
    for (const h of r.hits) box.append(hitCard(h, r.terms));
  }

  function searchView() {
    let timer = null;
    const input = el("input", {
      class: "search", type: "search", placeholder: "Ask your sources…", value: state.query,
      "aria-label": "Search your sources",
      oninput: (ev) => {
        state.query = ev.target.value;
        clearTimeout(timer);
        timer = setTimeout(drawResults, 150);
      },
    });
    const chips = el("div", { class: "chips" },
      E.TOPICS.map((t) => el("button", {
        class: "chip" + (state.topics.has(t.id) ? " is-on" : ""), text: t.label, "aria-pressed": String(state.topics.has(t.id)),
        onclick: () => { state.topics.has(t.id) ? state.topics.delete(t.id) : state.topics.add(t.id); render(); },
      })));
    const src = el("select", { "aria-label": "Limit to one source", onchange: (ev) => { state.source = ev.target.value; drawResults(); } },
      el("option", { value: "", text: "All sources" }),
      state.lib.docs.map((d, i) => {
        const o = el("option", { value: String(i), text: d.short });
        if (String(i) === state.source) o.selected = true;
        return o;
      }));
    const recs = el("label", { class: "check" },
      el("input", { type: "checkbox", checked: state.recsOnly, onchange: (ev) => { state.recsOnly = ev.target.checked; drawResults(); } }),
      " Graded recommendations only");
    view.replaceChildren(
      el("div", { class: "card" }, input, chips, el("div", { class: "row" }, recs, src)),
      el("div", { id: "results" }));
    drawResults();
    input.focus();
  }

  function sourcesView() {
    const lib = state.lib;
    const rows = lib.docs.map((d) => el("tr", {},
      el("td", {}, d.short, d.supersededBy ? el("div", { class: "small bad-ink", text: `Superseded by the ${d.supersededBy}` }) : null),
      el("td", { text: KIND_LABEL[d.kind] || d.kind }),
      el("td", { text: d.year ? String(d.year) : "" }),
      el("td", { class: "num", text: String(d.passages) }),
      el("td", { class: "num", text: d.recs ? String(d.recs) : "" })));
    view.replaceChildren(el("div", { class: "card" },
      el("h1", { class: "card-title", text: `${lib.docs.length} sources in “${lib.name}”` }),
      el("p", { class: "muted small", text: `${lib.chunks.length} passages, built ${new Date(lib.built).toLocaleString()}` }),
      el("table", { class: "table" },
        el("thead", {}, el("tr", {}, ["Source", "Kind", "Year", "Passages", "Graded recs"].map((h) => el("th", { text: h })))),
        el("tbody", {}, rows))));
  }

  function loadView() {
    view.replaceChildren(el("div", { class: "card" },
      el("h1", { class: "card-title", text: "Load your library file" }),
      el("p", { text: "Choose library.json, the file made by stroke-rag/ingest.mjs from your sources. It stays in this browser; nothing is uploaded." }),
      el("p", {}, el("input", { type: "file", accept: ".json,application/json", onchange: (ev) => ev.target.files[0] && pickFile(ev.target.files[0]) })),
      el("p", { id: "loadStatus", class: "muted", text: state.lib ? `Loaded now: ${state.lib.docs.length} sources, ${state.lib.chunks.length} passages.` : "No library loaded yet." }),
      state.lib ? el("button", { class: "btn", text: "Forget the loaded library", onclick: async () => {
        await SR.store.clear().catch(() => {});
        state.lib = null; state.index = null; render();
      } }) : null));
  }

  function render() {
    document.querySelectorAll(".nav-tab").forEach((b) => b.classList.toggle("is-on", b.dataset.view === state.view));
    if (!state.lib && state.view !== "load") state.view = "load";
    if (state.view === "search") searchView();
    else if (state.view === "sources") sourcesView();
    else loadView();
  }

  document.querySelectorAll(".nav-tab").forEach((b) => b.addEventListener("click", () => { state.view = b.dataset.view; render(); }));
  document.querySelector('[data-act="theme"]').addEventListener("click", () => {
    document.body.classList.toggle("dark");
    try { localStorage.setItem("strokeLibraryDark", document.body.classList.contains("dark") ? "1" : ""); } catch (e) { /* fine */ }
  });
  try {
    const pref = localStorage.getItem("strokeLibraryDark");
    if (pref === "1" || (pref === null && matchMedia("(prefers-color-scheme: dark)").matches)) document.body.classList.add("dark");
  } catch (e) { /* fine */ }

  boot();
})(window.SR);
