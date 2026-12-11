// Service worker: caches the app files so the app opens offline.
// Change CACHE whenever you upload new app files, so phones pick up the new version.
const CACHE = 'tt-calibration-tracker-v32';
const FILES = ['./', './index.html', './style.css', './app.js', './config.js',
  './manifest.webmanifest', './noc-logo.svg', './noc-logo.png', './icons/icon-192.png', './icons/icon-512.png',
  './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  // cache:'reload' skips the browser's own HTTP cache, so we never store an old copy again
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(FILES.map(f => c.add(new Request(f, {cache: 'reload'})))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;   // Google APIs etc. go straight to network
  // Network first: always load the newest files together (no old/new mix); fall back to the saved copy when offline.
  e.respondWith(
    fetch(u.href, {cache: 'no-cache'}).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); }
      return res;
    }).catch(() => caches.match(r, {ignoreSearch: true}))
  );
});
