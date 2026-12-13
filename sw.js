/* AHL AL-OUD — network-native worker.
   The storefront is online-first. Do not intercept API or product-image requests:
   let Safari fetch Supabase Storage images directly, with the browser's native cache. */
const WORKER_VERSION = 'ahl-al-oud-v26-network-native-20261214';

self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys
        .filter(key => key.startsWith('ahl-al-oud-') || key.startsWith('ahl-oud-'))
        .map(key => caches.delete(key)));
    } catch (error) {
      // Cache storage may be disabled or full on private/mobile browsers.
    }
    await self.clients.claim();
  })());
});

// Intentionally no fetch listener: network requests use the browser's native path.
