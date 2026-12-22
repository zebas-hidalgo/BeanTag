// BeanTag service worker: offline app shell + bounded media cache. API calls always go to network.
const CACHE = 'beantag-shell-v4';
const MEDIA_CACHE = 'beantag-media-v2';
const MEDIA_MAX_ENTRIES = 24;
const SCOPE = self.registration.scope; // e.g. https://host/beantag/

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxEntries) {
      const overflow = keys.length - maxEntries;
      for (let i = 0; i < overflow; i += 1) {
        await cache.delete(keys[i]);
      }
    }
  } catch (_) {}
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(c => c.addAll([SCOPE, SCOPE + 'manifest.json'])).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const allowed = new Set([CACHE, MEDIA_CACHE]);
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !allowed.has(k)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return; // never cache user data

  // Pages: network first, fall back to cached shell
  if (req.mode === 'navigate') {
    // Las páginas sueltas (privacidad, condiciones) no son la app: no deben ocupar su copia sin conexión
    if (url.pathname.endsWith('.html')) return;
    event.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(SCOPE, copy));
        return res;
      }).catch(() => caches.match(SCOPE))
    );
    return;
  }

  // Editorial & mascot media (/wrapped/, /mascot/): bounded stale-while-revalidate cache
  if (url.pathname.includes('/wrapped/') || url.pathname.includes('/mascot/')) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const network = fetch(req).then((res) => {
          if (res.ok) {
            cache.put(req, res.clone()).then(() => trimCache(MEDIA_CACHE, MEDIA_MAX_ENTRIES));
          }
          return res;
        }).catch(() => cached);
        return cached || network;
      })
    );
    return;
  }

  // Static app assets: stale-while-revalidate
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      const network = fetch(req).then(res => {
        if (res.ok) cache.put(req, res.clone());
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
