const CACHE = 'swemaps-v31';
const SHELL = ['./','./index.html','./style.css','./app.js','./manifest.webmanifest','./icons/icon-192.svg','./icons/icon-512.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(()=>self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });

// App-driven offline pre-caching: favorites' images and selected county chunks.
self.addEventListener('message', e => {
  const d = e.data || {};
  if (d.type !== 'cache-urls' || !Array.isArray(d.urls)) return;
  e.waitUntil(caches.open(CACHE).then(async c => {
    for (const u of d.urls.slice(0, 150)) {
      try {
        if (await c.match(u)) continue;
        const res = await fetch(u, { mode: 'no-cors', credentials: 'omit' });
        await c.put(u, res);
      } catch (_) {}
    }
  }));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Images: cache-first so pre-cached favorite images work offline.
  if (e.request.destination === 'image') {
    e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request)) || fetch(e.request)));
    return;
  }
  if (url.origin === location.origin) {
    const isData = url.pathname.includes('/data/');
    if (isData) {
      e.respondWith(caches.open(CACHE).then(async cache => {
        const cached = await cache.match(e.request);
        const net = fetch(e.request).then(res => { if (res && res.ok) cache.put(e.request, res.clone()); return res; }).catch(()=>null);
        return cached || net || new Response('{}', {headers:{'Content-Type':'application/json'}});
      }));
      return;
    }
    e.respondWith(caches.match(e.request).then(cached => {
      const net = fetch(e.request).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(()=>{}); return res; }).catch(()=>cached);
      return cached || net;
    }));
    return;
  }
  e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));
});
