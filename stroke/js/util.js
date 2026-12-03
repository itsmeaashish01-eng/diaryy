/* ================================================
   STROKE NOTES — util.js
   Small shared helpers. Everything hangs off window.ST

   Nothing here touches the document when the file loads, so the
   selftest can run it in Node with no DOM at all.
   ================================================ */
window.ST = window.ST || {};

(function (ST) {
  "use strict";

  const uid = () =>
    Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);

  const squash = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();

  /* Only http(s) links are ever made clickable: a `javascript:` URL typed
     or imported into a note must not run when tapped. */
  function safeUrl(u) {
    try {
      const url = new URL(String(u).trim());
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
    } catch (e) {
      return "";
    }
  }

  function hostOf(u) {
    try {
      return new URL(String(u)).hostname.replace(/^www\./, "");
    } catch (e) {
      return "";
    }
  }

  function fmtDate(ms) {
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }

  /* "moyamoya, Genetic ,, livedo" -> ["moyamoya", "genetic", "livedo"] */
  function parseTags(s) {
    const seen = new Set();
    for (const t of String(s || "").split(",")) {
      const tag = squash(t).toLowerCase();
      if (tag) seen.add(tag);
    }
    return [...seen];
  }

  /* Search across everything you typed in a topic, not just its title.
     Every word of the query has to appear somewhere. */
  function haystack(topic) {
    const parts = [topic.title, topic.category, (topic.tags || []).join(" ")];
    for (const b of topic.blocks || []) parts.push(b.text, b.caption, b.url);
    return parts.filter(Boolean).join(" ").toLowerCase();
  }

  function matches(topic, query) {
    const words = squash(query).toLowerCase().split(" ").filter(Boolean);
    if (!words.length) return true;
    const hay = haystack(topic);
    return words.every((w) => hay.includes(w));
  }

  /* An imported file is outside data: keep only the fields we know, of the
     types we expect, so a bad backup can't put anything odd in the store. */
  const BLOCK_TYPES = ["heading", "text", "image", "link"];
  function cleanTopic(t) {
    if (!t || typeof t !== "object" || typeof t.id !== "string") return null;
    const str = (v, n) => String(v == null ? "" : v).slice(0, n);
    return {
      id: str(t.id, 64),
      title: str(t.title, 200) || "Untitled",
      category: str(t.category, 80),
      tags: Array.isArray(t.tags) ? t.tags.map((x) => str(x, 40)).slice(0, 30) : [],
      created: Number(t.created) || Date.now(),
      updated: Number(t.updated) || Date.now(),
      blocks: (Array.isArray(t.blocks) ? t.blocks : [])
        .filter((b) => b && BLOCK_TYPES.includes(b.type))
        .map((b) => ({
          id: str(b.id, 64) || uid(),
          type: b.type,
          text: str(b.text, 100000),
          caption: str(b.caption, 1000),
          url: safeUrl(b.url),
          imageId: str(b.imageId, 64),
        })),
    };
  }

  ST.util = { uid, squash, safeUrl, hostOf, fmtDate, parseTags, matches, cleanTopic };
})(window.ST);
