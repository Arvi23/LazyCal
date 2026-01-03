// Minimal Service Worker to allow PWA installation
self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  return self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  // Pass through all requests to the network (simple caching strategy)
  e.respondWith(fetch(e.request));
});