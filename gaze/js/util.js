/* ================================================
   GAZE LAB — util.js
   Small shared helpers. Everything hangs off window.GZ

   Nothing here touches the document when the file loads, so the
   selftest can run it in Node with no DOM at all.
   ================================================ */
window.GZ = window.GZ || {};

(function (GZ) {
  "use strict";

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  /* The one way anything reaches the page. Text goes in as text —
     there is deliberately no option here that takes HTML. */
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
      node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return node;
  }

  /* SVG needs its own namespace; same contract as el(). */
  const SVGNS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs, ...kids) {
    const node = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "text") node.textContent = v;
      else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid) node.append(kid);
    return node;
  }

  let toastTimer = null;
  function toast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("is-on"), 3000);
  }

  /* localStorage, but a private-mode Safari that refuses to store
     anything must not take the app down with it. */
  const KEY = "gazeLab";
  function load() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "{}") || {};
    } catch (e) {
      return {};
    }
  }
  function save(patch) {
    const next = Object.assign(load(), patch);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch (e) { /* storage full or refused: the app still works */ }
    return next;
  }

  GZ.util = { clamp, lerp, el, svg, toast, load, save };
})(window.GZ);
