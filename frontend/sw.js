/* Seven12 — lightweight PWA shell cache (API always network). */
const CACHE = 'seven12-shell-v5';
/** Offline fallback only — do not precache unversioned CSS/JS (stale UI). */
const SHELL = [
  './assets/pwa/app-icon.svg',
  './manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.includes('/api/')) return;
  if (url.origin !== self.location.origin) return;
  const path = url.pathname.replace(/\\/g, '/');
  const isShellAsset = path.endsWith('.css') || path.endsWith('.js') || path.endsWith('.html') || path.endsWith('/');
  if (isShellAsset) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            caches.open(CACHE).then((c) => c.put(req, res.clone())).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req))
  );
});
