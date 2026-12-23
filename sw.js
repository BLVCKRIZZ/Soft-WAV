const CACHE_NAME = 'soft-wav-v23';
const CORE_ASSETS = [
  './',
  './index.html',
  './past-picks.html',
  './styles.css',
  './recommendation-engine.js',
  './app-shell.html',
  './js/app-shell.js',
  './js/data.js',
  './js/state.js',
  './js/pages/navigation.js',
  './js/pages/home.js',
  './js/pages/discover.js',
  './SoftWAV.jpeg',
  './Vynl Assets/WhatsApp Image 2026-12-22 at 23.54.28.jpeg',
  './Vynl Assets/WhatsApp Image 2026-12-22 at 23.54.34 (1).jpeg',
  './Vynl Assets/WhatsApp Image 2026-12-22 at 23.54.31 (1).jpeg',
  './Vynl Assets/WhatsApp Image 2026-12-22 at 23.54.30.jpeg',
  './Vynl Assets/WhatsApp Image 2026-12-22 at 23.54.34.jpeg',
  './Vynl Assets/WhatsApp Image 2026-12-22 at 23.54.32.jpeg',
  './Vynl Assets/WhatsApp Image 2026-12-22 at 23.54.33.jpeg',
  './Vynl Assets/WhatsApp Image 2026-12-22 at 23.54.33 (2).jpeg',
  './js/pages/artists.js',
  './js/pages/library.js',
  './js/pages/artist-catalog.js',
  './js/features/artist-detail.js',
  './js/features/playlist-generator.js',
  './js/features/saved-playlists.js',
  './js/features/ai-track-renderer.js',
  './js/features/chat.js',
  './js/features/artist-suggestions.js',
  './js/auth.js',
  './manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  const requests = CORE_ASSETS.map(asset => new Request(new URL(asset, self.location), { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(requests)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
