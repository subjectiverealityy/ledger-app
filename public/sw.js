// Ledgerly's offline cache (service worker).
//
// Keeps a copy of the app on the device so it opens even with no or slow internet, or when the
// browser fails to restore it from memory. Your ledgers are not stored here: they live in the
// browser's local storage, which this file never touches.
//
// - Opening the app: try the network for a few seconds (so a new deploy shows up straight away),
//   otherwise use the saved copy. A slow answer still updates the saved copy for next time.
// - The app's own files (scripts, styles, icons): use the saved copy if there is one. Built files
//   have a fingerprint in their name, so a new deploy uses new names and never gets an old copy.
// - Google Fonts: use the saved copy and refresh it in the background.

const CACHE = 'ledgerly-v1';
const NETWORK_WAIT_MS = 3000;

self.addEventListener('install', (event) => {
  // Save the page itself straight away; its scripts and styles are saved by the page once it has
  // loaded them (see registerServiceWorker in main.jsx), and by the fetch handler below.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add('./')).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ledgerly-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const isFont = (url) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';

// Store a copy of a good response. Opaque responses (cross-origin without CORS) are allowed for fonts.
const save = (request, response) => {
  if (response && (response.ok || response.type === 'opaque')) {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
  }
  return response;
};

// Opening the app (or reloading it).
const openPage = async (request) => {
  const cache = await caches.open(CACHE);
  const network = fetch(request).then((response) => {
    if (response.ok) cache.put('./', response.clone()).catch(() => {});
    return response;
  });
  const saved = await cache.match('./');
  if (!saved) return network; // first visit: nothing saved yet
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NETWORK_WAIT_MS));
  const fresh = await Promise.race([network.catch(() => null), timeout]);
  return fresh && fresh.ok ? fresh : saved;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (request.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith(openPage(request));
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(caches.match(request).then((saved) => saved || fetch(request).then((response) => save(request, response))));
    return;
  }

  if (isFont(url)) {
    event.respondWith(
      caches.match(request).then((saved) => {
        const refresh = fetch(request)
          .then((response) => save(request, response))
          .catch(() => saved);
        if (saved) event.waitUntil(refresh); // let the background refresh finish
        return saved || refresh;
      })
    );
  }
});
