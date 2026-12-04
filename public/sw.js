/* Service Worker de producción — MiCloset (Digital Closet V1.0)
 * - Compatible con GitHub Pages (/MiCloset/) usando rutas relativas al scope.
 * - App Shell (navegación): Network-First con respaldo offline.
 * - Assets estáticos (JS/CSS/iconos): Cache-First con actualización en caché.
 * - Supabase API y Storage privado: Network-Only (nunca almacena datos privados en caché compartida).
 */

const CACHE_NAME = 'micloset-pwa-v2';
const PRECACHE_PATHS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './icons/icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_PATHS.map((relPath) => {
            const url = new URL(relPath, self.registration.scope).href;
            return cache.add(url);
          })
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Nunca interceptar llamadas externas o a Supabase (Auth, PostgREST, Storage privado)
  if (
    url.origin !== self.location.origin ||
    url.hostname.includes('supabase.co')
  ) {
    return;
  }

  // Navegación principal: Network-First con respaldo al App Shell cacheado
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(async () => {
          const cachedExact = await caches.match(request);
          if (cachedExact) return cachedExact;
          const fallbackIndex = new URL('./index.html', self.registration.scope).href;
          return caches.match(fallbackIndex);
        })
    );
    return;
  }

  // Assets estáticos con hash (/assets/...) e iconos: Cache-First
  const isStaticAsset =
    url.pathname.includes('/assets/') ||
    url.pathname.includes('/icons/') ||
    url.pathname.endsWith('manifest.webmanifest');

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        });
      })
    );
  }
});
