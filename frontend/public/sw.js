// Kinspace Service Worker — hardened static-shell caching only.
// SECURITY RULE: Never cache /api/*, Supabase traffic, auth callbacks,
// tokens, private IOUs, personal expenses, or chat messages.
const CACHE_NAME = 'kinspace-shell-v2';
const SHELL_URLS = [
  '/',
  '/manifest.webmanifest',
  '/kinspace-favicon.svg',
  '/kinspace-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('kinspace-shell-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isSensitiveRequest(url, req) {
  if (req.method !== 'GET') return true;
  if (req.headers.has('authorization')) return true;
  if (url.origin !== self.location.origin) return true;
  if (url.pathname.startsWith('/api')) return true;
  if (url.pathname.startsWith('/auth/callback')) return true;
  return false;
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/images/') ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/kinspace-favicon.svg' ||
    url.pathname === '/kinspace-icon.png' ||
    url.pathname === '/kinspace-logo.svg' ||
    url.pathname === '/kinspace-logo-dark.svg'
  );
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Never intercept API, Supabase, auth callbacks, or authenticated requests.
  if (isSensitiveRequest(url, req)) return;

  // Navigation requests: network-first so updates land immediately; fall back offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(async () => {
        const cached = await caches.match('/');
        return cached || new Response('Offline — reconnect to load Kinspace.', { status: 503 });
      }),
    );
    return;
  }

  // Immutable hashed assets & local images: cache-first.
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((response) => {
            if (response.ok && response.type === 'basic') {
              const copy = response.clone();
              void caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
            }
            return response;
          }),
      ),
    );
  }
});
