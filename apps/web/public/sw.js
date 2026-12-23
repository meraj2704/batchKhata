/* Keeps the app shell on the phone so attendance opens without internet. Never stores API answers. */
const CACHE = 'bk-v1';
const SHELL = ['/app', '/app/attendance'];
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

/** Saves a page together with the scripts and styles it names. */
async function savePage(cache, path) {
  const res = await fetch(path, { credentials: 'same-origin' });
  if (!res.ok || res.redirected) return;
  const html = await res.clone().text();
  await cache.put(path, res);
  const files = [...new Set([...html.matchAll(/\/_next\/static\/[^"'\\\s)]+/g)].map((m) => m[0]))];
  await Promise.all(files.map(async (f) => { if (!(await cache.match(f))) await cache.add(f).catch(() => undefined); }));
}
self.addEventListener('message', (e) => {
  if (e.data === 'prepare') e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((p) => savePage(c, p).catch(() => undefined)))));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/_next/static/')) {
    e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })));
  } else if (e.request.mode === 'navigate' && url.pathname.startsWith('/app')) {
    e.respondWith(fetch(e.request).then((r) => { if (r.ok && !r.redirected && SHELL.includes(url.pathname)) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(url.pathname, copy)); } return r; })
      .catch(async () => (await caches.match(url.pathname)) || (await caches.match('/app/attendance')) || Response.error()));
  }
});
