/* ================================================
   STROKE NOTES — store.js
   Topics and photos, kept in this browser's IndexedDB.

   IndexedDB rather than localStorage (which the diary uses) because of
   the photos: localStorage holds about 5 MB as strings, which is a
   handful of angiogram screenshots. IndexedDB stores the images as
   Blobs and allows far more.

   It is still one browser's storage: clearing site data, or opening the
   page on another device, starts empty. Export is the backup.
   ================================================ */
(function (ST) {
  "use strict";
  const { cleanTopic } = ST.util;

  const DB_NAME = "strokeNotes";
  let dbPromise = null;

  function db() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains("topics")) d.createObjectStore("topics", { keyPath: "id" });
          if (!d.objectStoreNames.contains("images")) d.createObjectStore("images", { keyPath: "id" });
          if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta", { keyPath: "key" });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  async function run(storeName, mode, fn) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(storeName, mode);
      const result = fn(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(result && "result" in result ? result.result : result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Storage refused the write (is the disk full?)"));
    });
  }

  const allTopics = () => run("topics", "readonly", (s) => s.getAll());
  const getTopic = (id) => run("topics", "readonly", (s) => s.get(id));
  const putTopic = (t) => run("topics", "readwrite", (s) => s.put({ ...t, updated: Date.now() }));
  const getImage = (id) => run("images", "readonly", (s) => s.get(id));
  const putImage = (id, blob) => run("images", "readwrite", (s) => s.put({ id, blob }));
  const deleteImage = (id) => run("images", "readwrite", (s) => s.delete(id));
  const getMeta = async (key) => ((await run("meta", "readonly", (s) => s.get(key))) || {}).value;
  const setMeta = (key, value) => run("meta", "readwrite", (s) => s.put({ key, value }));

  async function deleteTopic(id) {
    const t = await getTopic(id);
    for (const b of (t && t.blocks) || []) if (b.imageId) await deleteImage(b.imageId);
    await run("topics", "readwrite", (s) => s.delete(id));
  }

  /* Each starter topic goes in once, remembered by id and revision, so
     topics added to seed.js later reach a notebook that already exists,
     and one you deleted doesn't come back. When a starter topic's `rev`
     goes up, the new text replaces the old only if you never edited it
     (seeded topics are stored with updated === created; any save of
     yours moves `updated`). Older notebooks kept a yes/no flag (v1) or a
     list of ids (v2); both count as revision 1. */
  async function ensureSeed() {
    let revs = await getMeta("seededRevs");
    if (!revs || typeof revs !== "object") {
      revs = {};
      const ids = await getMeta("seededIds");
      if (Array.isArray(ids)) ids.forEach((id) => { revs[id] = 1; });
      else if (await getMeta("seeded")) revs["seed-grange-syndrome"] = 1;
    }
    let changed = 0;
    for (const t of ST.seed.seedTopics()) {
      const rev = t.rev || 1;
      if (revs[t.id] >= rev) continue;
      if (revs[t.id]) {
        const mine = await getTopic(t.id);
        if (!mine) { revs[t.id] = rev; changed++; continue; } // you deleted it
        if (mine.updated !== mine.created) { revs[t.id] = rev; changed++; continue; } // you edited it
      }
      await run("topics", "readwrite", (s) => s.put(t));
      revs[t.id] = rev;
      changed++;
    }
    if (changed || !(await getMeta("seededRevs"))) await setMeta("seededRevs", revs);
    return changed;
  }

  /* ---- backup ------------------------------------------------------- */

  const blobToDataUrl = (blob) =>
    new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });

  async function exportAll() {
    const topics = await allTopics();
    const images = {};
    for (const t of topics)
      for (const b of t.blocks || [])
        if (b.imageId && !images[b.imageId]) {
          const rec = await getImage(b.imageId);
          if (rec) images[b.imageId] = await blobToDataUrl(rec.blob);
        }
    return { app: "stroke-notes", version: 1, exported: new Date().toISOString(), topics, images };
  }

  /* Merges: a topic with the same id is replaced, others are added. */
  async function importAll(data) {
    if (!data || data.app !== "stroke-notes" || !Array.isArray(data.topics))
      throw new Error("That file isn't a Stroke Notes backup");
    let count = 0;
    const images = data.images && typeof data.images === "object" ? data.images : {};
    for (const raw of data.topics) {
      const t = cleanTopic(raw);
      if (!t) continue;
      for (const b of t.blocks) {
        const src = images[b.imageId];
        if (b.type === "image" && typeof src === "string" && /^data:image\/(png|jpeg|gif|webp);base64,/.test(src)) {
          const blob = await (await fetch(src)).blob();
          await putImage(b.imageId, blob);
        }
      }
      await run("topics", "readwrite", (s) => s.put(t));
      count++;
    }
    return count;
  }

  ST.store = {
    allTopics, getTopic, putTopic, deleteTopic, getImage, putImage, deleteImage,
    ensureSeed, exportAll, importAll,
  };
})(window.ST);
