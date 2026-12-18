const CACHE = 'swemaps-v31';
const SHELL = ['./','./index.html','./style.css','./app.js','./manifest.webmanifest','./icons/icon-192.svg','./icons/icon-512.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(()=>self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });

// App-driven offline pre-caching: favorites' images and selected county chunks.
// Also stores the "watch favorites" list so a periodic sync can check it in
// the background, and handles push messages from the SweMaps worker.
self.addEventListener('message', e => {
  const d = e.data || {};
  if (d.type === 'set-watch-favs' && Array.isArray(d.favs)) {
    e.waitUntil(caches.open(CACHE).then(c => c.put('./__watch-favs__', new Response(JSON.stringify(d.favs), { headers: { 'Content-Type': 'application/json' } }))));
    return;
  }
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

self.addEventListener('periodicsync', e => {
  if (e.tag !== 'swemaps-health') return;
  e.waitUntil((async () => {
    try {
      const c = await caches.open(CACHE);
      const watched = await c.match('./__watch-favs__');
      const favs = watched ? await watched.json() : [];
      if (!favs.length) return;
      const res = await fetch('./data/health.json', { cache: 'no-store' });
      if (!res.ok) return;
      const health = (await res.json()).cams || {};
      const broken = favs.filter(f => health[f.id] && health[f.id].ok === false);
      if (!broken.length) return;
      const names = broken.slice(0, 3).map(f => f.name || f.id).join(', ');
      await self.registration.showNotification('SweMaps', {
        body: `${broken.length} bevakad(e) kamera(or) svarar inte: ${names}`,
        icon: './icons/icon-192.svg',
        tag: 'swemaps-health'
      });
    } catch (_) {}
  })());
});

self.addEventListener('push', e => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch (_) { data = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(data.title || 'SweMaps', {
    body: data.body || 'Uppdatering från SweMaps',
    icon: './icons/icon-192.svg',
    data: { url: data.url || './' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(clients.openWindow(url));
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
