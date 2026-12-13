const CACHE_NAME = 'ahl-al-oud-v23-storefront-final-20261213';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css?v=20261213-stable-final-03',
  './app.js?v=20261213-stable-final-03',
  './config.js?v=20261213-stable-final-03',
  './manifest.webmanifest?v=20261213-stable-final-03',
  './assets/icon.svg?v=20261213-stable-final-03',
  './reference-theme.css?v=20261213-stable-final-03',
  './reference-theme.js?v=20261213-stable-final-03',
  './assets/christmas-hero.webp?v=20261213-stable-final-03'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache shell assets independently: one unavailable optional file must not block the whole site.
    await Promise.all(CORE_ASSETS.map(async asset => {
      try {
        const request = new Request(asset, { cache: 'reload' });
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
      } catch (error) {
        // The page can still load the asset directly from the network.
      }
    }));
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

  // Cache public product images from Supabase so repeat visits and flaky connections
  // can reuse already downloaded product photos.
  const isProductImage = url.origin === 'https://ioxsycahiemtbeqsxvlj.supabase.co' &&
    url.pathname.startsWith('/storage/v1/object/public/product-images/');
  if (isProductImage) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok || response.type === 'opaque') {
          // A full storage quota must never turn a successfully loaded image into a failure.
          try {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          } catch (cacheError) {
            // Keep using the network response if the browser cannot cache the image.
          }
        }
        return response;
      } catch (error) {
        return cached || Response.error();
      }
    })());
    return;
  }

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
