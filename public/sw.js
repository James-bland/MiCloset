/* Service Worker base para MiCloset (Digital Closet V1.0)
 * En la Etapa 9 se ampliará con estrategia de caché avanzada y soporte offline completo.
 */
const CACHE_NAME = 'micloset-shell-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // Nunca cachear peticiones a la API de Supabase para mantener datos frescos
  if (url.hostname.includes('supabase.co')) return;
  event.respondWith(fetch(event.request));
});
