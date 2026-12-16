/* COREBALL service worker: offline support for the installed app.
 *
 * Network-first: when online, players always get the latest deploy (the game's own
 * update check in src/app/updates.js then reloads between shots). Every successful
 * response is also cached, so after one full visit the game works offline.
 * Bump CACHE only to force-clear old caches; ordinary releases need no change here.
 */
const CACHE = 'coreball-runtime-v1';
const SHELL = ['./', './index.html'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  // The update check asks for a fresh index.html; never answer it from the cache.
  if (url.searchParams.has('_update') || request.cache === 'no-store') return;
  // Partial (Range) responses can't be cached; let the browser handle media streaming.
  if (request.headers.has('range')) return;

  const isPage = request.mode === 'navigate';
  // All page loads (?seed=…, ?v=…) share one cached copy of index.html.
  const key = isPage ? new Request('./index.html') : request;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(key, copy));
        }
        return response;
      })
      .catch(() =>
        caches
          .match(key)
          .then((hit) => hit || (isPage ? caches.match('./') : undefined))
          .then((hit) => hit || Response.error()),
      ),
  );
});
