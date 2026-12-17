/* global self, caches, fetch, URL, Response */
/**
 * Dialed offline service worker (web / home-screen app only).
 *
 * This is a template: `scripts/build-service-worker.mjs` fills in VERSION and
 * PRECACHE after `expo export` and writes the result to `dist/sw.js`.
 *
 * - Install: download every file of this build, so the app opens with no signal.
 * - Pages: try the network first (to pick up new versions), fall back to the
 *   cached app shell when offline or slow.
 * - Everything else: serve from cache, filling it from the network on a miss.
 *   Build files have content hashes in their names, so a cached copy is never stale.
 */
const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;
const CACHE = `dialed-${VERSION}`;
const SHELL = '/index.html';
const NETWORK_TIMEOUT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key.startsWith('dialed-') && key !== CACHE).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

async function handleNavigation(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await withTimeout(fetch(request), NETWORK_TIMEOUT_MS);
    if (response.ok) {
      cache.put(SHELL, response.clone());
      return response;
    }
    const shell = await cache.match(SHELL);
    return shell ?? response;
  } catch {
    const shell = await cache.match(SHELL);
    return shell ?? new Response('Dialed is offline and has not been cached yet.', { status: 503 });
  }
}

async function handleAsset(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
  } else {
    event.respondWith(handleAsset(request));
  }
});
