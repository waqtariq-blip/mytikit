// Keeps the gate scanner page usable with no internet.
// Page: try the network first (to pick up updates), fall back to the saved copy.
// Scanner library: saved copy first.
const CACHE = 'mytikit-gate-v2';
const PAGE = new URL('gate-tickets.html', self.registration.scope).pathname;
const LIB = new URL('assets/jsQR.js', self.location).pathname;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([PAGE, LIB])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('mytikit-gate-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (url.pathname === PAGE) {
    e.respondWith((async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4000);
      try {
        const res = await fetch(e.request, { signal: ctrl.signal });
        if (res.ok) (await caches.open(CACHE)).put(PAGE, res.clone());
        return res;
      } catch (err) {
        return (await caches.match(PAGE)) || Response.error();
      } finally { clearTimeout(t); }
    })());
    return;
  }

  if (url.pathname === LIB) {
    e.respondWith(caches.match(LIB).then(r => r || fetch(e.request)));
  }
});
