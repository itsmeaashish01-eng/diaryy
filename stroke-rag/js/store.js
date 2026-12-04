/* ================================================
   STROKE LIBRARY — store.js
   Keeps the library file in this browser, in IndexedDB.

   localStorage tops out around 5 MB and a library is about that size, so
   it goes to IndexedDB instead. One record, replaced whole on each load.
   Nothing leaves the device: there is no server and no account.
   ================================================ */
window.SR = window.SR || {};

(function (SR) {
  "use strict";

  const DB = "strokeLibrary", STORE = "library", KEY = "current";

  function open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function tx(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => { db.close(); resolve(req && req.result); };
      t.onerror = () => { db.close(); reject(t.error); };
    });
  }

  /* A library is outside data: check its shape before anything draws it. */
  function validate(lib) {
    if (!lib || lib.version !== 1 || !Array.isArray(lib.docs) || !Array.isArray(lib.chunks)) {
      throw new Error("This is not a Stroke Library file (made by stroke-rag/ingest.mjs).");
    }
    for (const c of lib.chunks) {
      if (typeof c.text !== "string" || !lib.docs[c.src]) throw new Error("The library file is damaged.");
      if (!Array.isArray(c.topics)) c.topics = [];
    }
    return lib;
  }

  SR.store = {
    load: () => tx("readonly", (s) => s.get(KEY)),
    save: (lib) => tx("readwrite", (s) => s.put(validate(lib), KEY)),
    clear: () => tx("readwrite", (s) => s.delete(KEY)),
    validate,
  };
})(window.SR);
