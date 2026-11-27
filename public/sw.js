const ROOT = new URL('./', self.location.href);
const PREFIX = `maclehose-guide:${ROOT.pathname}:`;
const CACHE = PREFIX + 'v3-map-a';
const url = path => new URL(path, ROOT).href;
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const response = await fetch(ROOT);
  const html = await response.text();
  const assets = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)]
    .map(m => new URL(m[1], ROOT))
    .filter(u => u.origin === ROOT.origin && u.pathname.includes('/assets/'))
    .map(u => u.href);
  try {
    const manifest = await fetch(url('offline-assets.json'));
    if (manifest.ok) for (const path of await manifest.json()) assets.push(url(path));
  } catch { /* Development previews do not have the production asset manifest. */ }
  await cache.put(ROOT, new Response(html, {headers:{'Content-Type':'text/html;charset=utf-8'}}));
  await cache.addAll([...new Set(['data/guide.json','data/routes.geojson','data/maclehose-1-2.gpx','images/ham-tin.webp','images/landsd-logo.jpg'].map(url).concat(assets))]);
  self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const requestUrl = new URL(event.request.url);
  if (event.request.method !== 'GET' || requestUrl.origin !== ROOT.origin || !requestUrl.pathname.startsWith(ROOT.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(event.request);
      if (response.ok) await cache.put(event.request, response.clone());
      return response;
    } catch (error) {
      const saved = await cache.match(event.request);
      if (saved) return saved;
      if (event.request.mode === 'navigate') {
        const home = await cache.match(ROOT);
        if (home) return home;
      }
      throw error;
    }
  })());
});
