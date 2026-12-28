// Service worker: makes the app installable and shows a notice instead of the
// browser error page when a page cannot load. It never caches pages or API
// responses -- account data has one offline cache, in the app, keyed by user
// (src/shared/lib/offline/response-cache.ts).
const CACHE_PREFIX = 'vitalis-shell-';
const CACHE = `${CACHE_PREFIX}v1`; // bump when offline.html changes
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE).map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Only page loads are handled. Everything else, the API above all, goes to the
// browser untouched.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(request).catch(() => caches.match(OFFLINE_URL).then((page) => page || Response.error())),
  );
});
