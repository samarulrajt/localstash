// Offline app shell. Data never passes through here; it comes over the direct WebRTC connection.
const CACHE = 'local-stash-app-v3';
const SHELL = ['./', 'index.html', 'app.js', 'app.css', 'p2p.js', 'icons.js', '../fonts/DMSans.woff', '../fonts/ArchivoBlack.woff', 'manifest.webmanifest', 'icons/192.png', 'icons/512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // relay traffic is never touched
  // Network first so updates arrive quickly; fall back to cache when offline.
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
