const CACHE_NAME = 'ahl-al-oud-v20-domain-restored-20261212';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css?v=20261212-launch-final-03',
  './app.js?v=20261212-launch-final-03',
  './config.js?v=20261212-launch-final-03',
  './manifest.webmanifest?v=20261212-launch-final-03',
  './assets/icon.svg?v=20261212-launch-final-03',
  './reference-theme.css?v=20261212-launch-final-03',
  './reference-theme.js?v=20261212-launch-final-03',
  './assets/christmas-hero.webp?v=20261212-launch-final-03'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache only the files required to paint the storefront shell.
    await cache.addAll(CORE_ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter(key => key.startsWith('ahl-al-oud-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isDocument = request.mode === 'navigate' ||
    url.pathname.endsWith('.html') || url.pathname.endsWith('/');
  const isScriptOrStyle = /\.(js|css)$/i.test(url.pathname);
  const isLocalImage = /\.(png|jpe?g|webp|svg)$/i.test(url.pathname);

  if (isDocument || isScriptOrStyle) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      try {
        const response = await fetch(new Request(request, { cache: 'no-store' }));
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        if (cached) return cached;
        if (isDocument) return (await caches.match('./index.html')) || Response.error();
        return Response.error();
      }
    })());
    return;
  }

  if (isLocalImage) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    })());
  }
});
