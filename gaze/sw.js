/* ================================================
   GAZE LAB — sw.js
   The service worker. The whole app is static and touches no network,
   so the rule is simple: cache everything on install, serve from the
   cache first. It then opens from the home screen on a ward with no
   signal, which is where it is most likely to be used.
   ================================================ */

/* Bump this to roll out a new version; old caches are cleared on activate. */
const VERSION = "gazelab-v1";

const SHELL_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./manifest.webmanifest",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./js/util.js",
  "./js/anatomy.js",
  "./js/lesions.js",
  "./js/model.js",
  "./js/localize.js",
  "./js/cases.js",
  "./js/technique.js",
  "./js/face.js",
  "./js/ui.js",
  "./js/app.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("gazelab-") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match("./index.html")))
  );
});
