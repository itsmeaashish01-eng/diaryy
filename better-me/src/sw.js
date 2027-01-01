// The service worker: makes the app open with no connection, and shows
// reminders. It never caches /api, so journal data isn't kept here.
// vite.config.ts fills in the version and file list at build time.

const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = 'better-me-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('better-me-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const want = e.request.mode === 'navigate' ? '/' : e.request;
  e.respondWith(caches.match(want, { cacheName: CACHE, ignoreSearch: e.request.mode === 'navigate' }).then((hit) => hit || fetch(e.request)));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* show something anyway: iOS revokes silent pushes */ }
  e.waitUntil(self.registration.showNotification(d.title || 'Better Me', {
    body: d.body || 'A moment for you.',
    icon: '/icons/icon-192.png', badge: '/icons/badge.png', tag: d.tag, renotify: !!d.tag,
    data: { url: d.url || '/', key: d.key },
    // Desktop and Android draw these. iPhone doesn't, so tapping opens the
    // app with the same choices in a sheet.
    actions: d.key ? [{ action: 'snooze', title: 'Snooze 30 min' }] : [],
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { url, key } = e.notification.data || {};
  if (e.action === 'snooze' && key) {
    e.waitUntil(fetch('/api/push/snooze', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, minutes: 30 }) }));
    return;
  }
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs[0];
    if (!c) return self.clients.openWindow(url || '/');
    c.postMessage({ go: url });
    return c.focus();
  }));
});
