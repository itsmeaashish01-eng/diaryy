/* ================================================
   STROKE NOTES — ui.js
   The three screens: the topic list, a topic to read, and the same
   topic opened for editing.

   Everything you type is shown with textContent, never as HTML, so a
   pasted snippet with markup in it shows up as text and cannot run.
   Line breaks are kept by CSS (white-space: pre-wrap), which is all the
   formatting a note needs: "•" bullets and blank lines.
   ================================================ */
(function (ST) {
  "use strict";
  const { uid, safeUrl, hostOf, fmtDate, parseTags, matches } = ST.util;
  const { store } = ST;

  const view = () => document.getElementById("view");

  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "text") node.textContent = v;
      else if (k === "class") node.className = v;
      else if (k === "value") node.value = v;
      else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) node.append(kid);
    return node;
  }

  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("is-on");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove("is-on"), 2600);
  }

  /* Object URLs for photos are made per render and released on the next,
     or every re-render would leak a copy of each image. */
  let liveUrls = [];
  function releaseUrls() {
    liveUrls.forEach((u) => URL.revokeObjectURL(u));
    liveUrls = [];
  }
  async function imageUrl(id) {
    const rec = id && (await store.getImage(id));
    if (!rec) return "";
    const u = URL.createObjectURL(rec.blob);
    liveUrls.push(u);
    return u;
  }

  /* Phone photos are 4000px and several MB. 1800px on the long side is
     still sharp for an angiogram on a laptop screen, at a tenth the size. */
  async function shrink(file) {
    const MAX = 1800;
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
      if (scale === 1 && file.size < 1.5e6) return file;
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const type = file.type === "image/png" && file.size < 3e6 ? "image/png" : "image/jpeg";
      return await new Promise((res) => c.toBlob((b) => res(b || file), type, 0.88));
    } catch (e) {
      return file; // a format the browser can't decode: keep the original
    }
  }

  /* ---- topic list --------------------------------------------------- */

  const listState = { q: "", cat: "" };

  async function showList() {
    releaseUrls();
    location.hash = "";
    const topics = (await store.allTopics()).sort((a, b) => a.title.localeCompare(b.title));
    const cats = [...new Set(topics.map((t) => t.category).filter(Boolean))].sort();

    const listEl = el("div", { class: "topic-list" });
    function fill() {
      listEl.replaceChildren();
      const shown = topics.filter((t) => (!listState.cat || t.category === listState.cat) && matches(t, listState.q));
      if (!shown.length) {
        listEl.append(el("p", { class: "empty", text: topics.length ? "Nothing matches." : "No topics yet. Add the first one." }));
        return;
      }
      let lastCat = null;
      for (const t of shown.sort((a, b) => (a.category || "~").localeCompare(b.category || "~") || a.title.localeCompare(b.title))) {
        if (t.category !== lastCat) {
          lastCat = t.category;
          listEl.append(el("h3", { class: "cat-head", text: t.category || "Uncategorised" }));
        }
        const photos = (t.blocks || []).filter((b) => b.type === "image").length;
        listEl.append(
          el("button", { class: "topic-card", onclick: () => openTopic(t.id) },
            el("span", { class: "topic-title", text: t.title }),
            el("span", { class: "topic-meta",
              text: [fmtDate(t.updated), photos ? photos + " photo" + (photos > 1 ? "s" : "") : ""].filter(Boolean).join(" · ") }),
            (t.tags || []).length ? el("span", { class: "chips" }, t.tags.slice(0, 6).map((g) => el("span", { class: "chip", text: g }))) : null
          )
        );
      }
    }

    const search = el("input", { type: "search", class: "search", placeholder: "Search titles, notes, tags…", value: listState.q,
      oninput: (e) => { listState.q = e.target.value; fill(); } });
    const catSel = el("select", { class: "cat-select", "aria-label": "Category",
      onchange: (e) => { listState.cat = e.target.value; fill(); } },
      el("option", { value: "", text: "All categories" }),
      cats.map((c) => { const o = el("option", { value: c, text: c }); if (c === listState.cat) o.selected = true; return o; }));

    view().replaceChildren(
      el("div", { class: "list-head" },
        el("h1", { class: "page-title", text: "Stroke Notes" }),
        el("button", { class: "btn primary", onclick: newTopic, text: "+ New topic" })),
      el("div", { class: "filters" }, search, catSel),
      listEl
    );
    fill();
  }

  async function newTopic() {
    const t = { id: uid(), title: "New topic", category: listState.cat || "", tags: [],
      created: Date.now(), blocks: [{ id: uid(), type: "text", text: "", caption: "", url: "", imageId: "" }] };
    await store.putTopic(t);
    openTopic(t.id, true);
  }

  /* ---- one topic ---------------------------------------------------- */

  async function openTopic(id, editing) {
    releaseUrls();
    const t = await store.getTopic(id);
    if (!t) return showList();
    location.hash = "topic/" + encodeURIComponent(id);
    window.scrollTo(0, 0);
    return editing ? renderEdit(t) : renderRead(t);
  }

  async function renderRead(t) {
    const body = el("article", { class: "topic-body" });
    for (const b of t.blocks || []) {
      if (b.type === "heading" && b.text) body.append(el("h2", { class: "blk-heading", text: b.text }));
      else if (b.type === "text" && b.text) body.append(el("p", { class: "blk-text", text: b.text }));
      else if (b.type === "link") {
        const href = safeUrl(b.url);
        if (href) body.append(el("p", { class: "blk-link" },
          el("a", { href, target: "_blank", rel: "noopener noreferrer", text: b.text || href }),
          el("span", { class: "host", text: " ↗ " + hostOf(href) })));
      } else if (b.type === "image") {
        const src = await imageUrl(b.imageId);
        if (!src) continue;
        const img = el("img", { src, alt: b.caption || "Photo", loading: "lazy", onclick: () => lightbox(src, b.caption) });
        body.append(el("figure", { class: "blk-image" }, img, b.caption ? el("figcaption", { text: b.caption }) : null));
      }
    }
    if (!body.childElementCount) body.append(el("p", { class: "empty", text: "Empty. Tap Edit to write." }));

    view().replaceChildren(
      el("div", { class: "topic-bar" },
        el("button", { class: "btn ghost", onclick: showList, text: "← All topics" }),
        el("button", { class: "btn primary", onclick: () => openTopic(t.id, true), text: "✎ Edit" })),
      el("p", { class: "eyebrow", text: t.category || "Uncategorised" }),
      el("h1", { class: "page-title", text: t.title }),
      (t.tags || []).length ? el("div", { class: "chips" }, t.tags.map((g) => el("span", { class: "chip", text: g }))) : null,
      body,
      el("p", { class: "stamp", text: "Last edited " + fmtDate(t.updated) })
    );
  }

  function lightbox(src, caption) {
    const box = el("div", { class: "lightbox", role: "dialog", "aria-label": "Photo", onclick: () => box.remove() },
      el("img", { src, alt: caption || "Photo" }), caption ? el("p", { text: caption }) : null);
    document.body.append(box);
  }

  /* ---- editing ------------------------------------------------------
     Saves as you type (half a second after you stop), so there is no
     Save button to forget. Done just goes back to reading. */
  function renderEdit(t) {
    let timer = null;
    const status = el("span", { class: "save-status", text: "Saved" });
    const save = (now) => {
      status.textContent = "Saving…";
      clearTimeout(timer);
      const go = () => store.putTopic(t)
        .then(() => { status.textContent = "Saved"; })
        .catch((e) => { status.textContent = "Not saved"; toast("Couldn't save: " + e.message); });
      return now ? go() : (timer = setTimeout(go, 500));
    };

    const blocksEl = el("div", { class: "edit-blocks" });

    const move = (i, d) => {
      const j = i + d;
      if (j < 0 || j >= t.blocks.length) return;
      [t.blocks[i], t.blocks[j]] = [t.blocks[j], t.blocks[i]];
      save(true); drawBlocks();
    };
    const remove = async (i) => {
      const b = t.blocks[i];
      t.blocks.splice(i, 1);
      if (b.imageId) await store.deleteImage(b.imageId);
      save(true); drawBlocks();
    };
    const add = (type, extra) => {
      const b = { id: uid(), type, text: "", caption: "", url: "", imageId: "", ...extra };
      t.blocks.push(b);
      save(true); drawBlocks();
      const last = blocksEl.lastElementChild;
      if (last) { last.scrollIntoView({ behavior: "smooth", block: "center" }); const f = last.querySelector("textarea,input"); if (f) f.focus(); }
    };

    async function addPhotos(files) {
      const imgs = [...files].filter((f) => f.type.startsWith("image/"));
      if (!imgs.length) return;
      toast("Adding " + imgs.length + " photo" + (imgs.length > 1 ? "s" : "") + "…");
      for (const f of imgs) {
        const id = uid();
        try {
          await store.putImage(id, await shrink(f));
          t.blocks.push({ id: uid(), type: "image", text: "", caption: "", url: "", imageId: id });
        } catch (e) {
          toast("Couldn't store a photo: " + e.message);
        }
      }
      await save(true);
      await drawBlocks();
      blocksEl.lastElementChild && blocksEl.lastElementChild.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    const area = (b, key, ph, cls) => {
      const ta = el("textarea", { class: cls || "ta", placeholder: ph, value: b[key] || "", rows: 1,
        oninput: (e) => { b[key] = e.target.value; grow(e.target); save(); } });
      requestAnimationFrame(() => grow(ta));
      return ta;
    };

    async function drawBlocks() {
      releaseUrls();
      blocksEl.replaceChildren();
      for (let i = 0; i < t.blocks.length; i++) {
        const b = t.blocks[i];
        let inner;
        if (b.type === "heading") inner = el("input", { class: "in heading-in", placeholder: "Heading", value: b.text,
          oninput: (e) => { b.text = e.target.value; save(); } });
        else if (b.type === "text") inner = area(b, "text", "Write… (start a line with • for bullets)");
        else if (b.type === "link") inner = el("div", { class: "link-edit" },
          el("input", { class: "in", placeholder: "Link text", value: b.text, oninput: (e) => { b.text = e.target.value; save(); } }),
          el("input", { class: "in", type: "url", placeholder: "https://…", value: b.url,
            oninput: (e) => { b.url = e.target.value.trim(); save(); } }));
        else if (b.type === "image") {
          const src = await imageUrl(b.imageId);
          inner = el("div", { class: "img-edit" },
            src ? el("img", { src, alt: b.caption || "Photo" }) : el("p", { class: "empty", text: "Photo missing" }),
            el("input", { class: "in", placeholder: "Caption (e.g. Left ICA injection, lateral view)", value: b.caption,
              oninput: (e) => { b.caption = e.target.value; save(); } }));
        }
        blocksEl.append(el("div", { class: "edit-block type-" + b.type },
          el("div", { class: "blk-tools" },
            el("span", { class: "blk-kind", text: { heading: "Heading", text: "Text", link: "Link", image: "Photo" }[b.type] }),
            el("button", { class: "mini", title: "Move up", "aria-label": "Move up", onclick: () => move(i, -1), text: "↑" }),
            el("button", { class: "mini", title: "Move down", "aria-label": "Move down", onclick: () => move(i, 1), text: "↓" }),
            twoTap(el("button", { class: "mini danger", title: "Delete", "aria-label": "Delete block", text: "✕" }),
              b.text || b.imageId ? "Delete?" : null, () => remove(i))),
          inner));
      }
      if (!t.blocks.length) blocksEl.append(el("p", { class: "empty", text: "Add text, a heading, a photo or a link below." }));
    }

    const fileIn = el("input", { type: "file", accept: "image/*", multiple: true, hidden: true,
      onchange: (e) => { addPhotos(e.target.files); e.target.value = ""; } });

    /* Paste a screenshot straight in (⌘V / Ctrl+V), or drop image files
       anywhere on the page. Removed again when you leave the editor. */
    const onPaste = (e) => {
      const files = [...(e.clipboardData ? e.clipboardData.files : [])];
      if (files.some((f) => f.type.startsWith("image/"))) { e.preventDefault(); addPhotos(files); }
    };
    const onDrop = (e) => { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); addPhotos(e.dataTransfer.files); } };
    const onOver = (e) => e.preventDefault();
    document.addEventListener("paste", onPaste);
    document.addEventListener("drop", onDrop);
    document.addEventListener("dragover", onOver);
    ST.ui.leaveEdit = () => {
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("drop", onDrop);
      document.removeEventListener("dragover", onOver);
      ST.ui.leaveEdit = null;
    };
    const leave = async (to) => {
      clearTimeout(timer);
      await save(true);
      ST.ui.leaveEdit && ST.ui.leaveEdit();
      to();
    };

    const deleteTopic = async () => {
      clearTimeout(timer);
      ST.ui.leaveEdit && ST.ui.leaveEdit();
      await store.deleteTopic(t.id);
      toast("Deleted");
      showList();
    };

    view().replaceChildren(
      el("div", { class: "topic-bar sticky" },
        el("button", { class: "btn ghost", onclick: () => leave(showList), text: "← All topics" }),
        status,
        el("button", { class: "btn primary", onclick: () => leave(() => openTopic(t.id)), text: "✓ Done" })),
      el("div", { class: "meta-edit" },
        el("input", { class: "in title-in", placeholder: "Title", value: t.title,
          oninput: (e) => { t.title = e.target.value || "Untitled"; save(); } }),
        el("div", { class: "row" },
          el("input", { class: "in", placeholder: "Category (e.g. Neurovascular syndromes)", value: t.category, list: "catList",
            oninput: (e) => { t.category = e.target.value.trim(); save(); } }),
          el("input", { class: "in", placeholder: "Tags, comma separated", value: (t.tags || []).join(", "),
            oninput: (e) => { t.tags = parseTags(e.target.value); save(); } }))),
      blocksEl,
      el("div", { class: "add-bar" },
        el("span", { class: "add-label", text: "Add:" }),
        el("button", { class: "btn", onclick: () => add("text"), text: "¶ Text" }),
        el("button", { class: "btn", onclick: () => add("heading"), text: "H Heading" }),
        el("button", { class: "btn", onclick: () => fileIn.click(), text: "📷 Photo" }),
        el("button", { class: "btn", onclick: () => add("link"), text: "🔗 Link" }),
        fileIn),
      el("p", { class: "hint", text: "Tip: paste a screenshot (⌘V) or drag image files onto the page to add them." }),
      el("div", { class: "danger-zone" },
        twoTap(el("button", { class: "btn danger", text: "Delete topic" }),
          "Tap again to delete this topic and its photos", deleteTopic))
    );
    store.allTopics().then((all) => {
      const dl = el("datalist", { id: "catList" }, [...new Set(all.map((x) => x.category).filter(Boolean))].map((c) => el("option", { value: c })));
      view().append(dl);
    });
    drawBlocks();
  }

  /* Deleting asks for a second tap instead of confirm(): embedded pages
     (claude.ai, some in-app browsers) silently block confirm dialogs,
     which would make delete do nothing. armedText null = no second tap. */
  function twoTap(btn, armedText, fn) {
    const label = btn.textContent;
    let armed = null;
    btn.addEventListener("click", () => {
      if (!armedText || armed) { clearTimeout(armed); armed = null; return fn(); }
      btn.textContent = armedText;
      btn.classList.add("armed");
      armed = setTimeout(() => { armed = null; btn.textContent = label; btn.classList.remove("armed"); }, 3000);
    });
    return btn;
  }

  function grow(ta) {
    ta.style.height = "auto";
    ta.style.height = ta.scrollHeight + 2 + "px";
  }

  /* ---- backup ------------------------------------------------------- */

  async function exportBackup() {
    const data = await store.exportAll();
    const blob = new Blob([JSON.stringify(data)], { type: "application/json" });
    const a = el("a", { href: URL.createObjectURL(blob), download: "stroke-notes-" + new Date().toISOString().slice(0, 10) + ".json" });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast("Exported " + data.topics.length + " topics");
  }

  function importBackup() {
    const input = el("input", { type: "file", accept: "application/json,.json" });
    input.onchange = async () => {
      try {
        const n = await store.importAll(JSON.parse(await input.files[0].text()));
        toast("Imported " + n + " topics");
        showList();
      } catch (e) {
        toast("Import failed: " + e.message);
      }
    };
    input.click();
  }

  ST.ui = { showList, openTopic, exportBackup, importBackup, toast, leaveEdit: null };
})(window.ST);
