// StudyFlow Service Worker
const CACHE_NAME = 'studyflow-v26';

const LOCAL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/studyflow-icon-icon.svg',
  './icons/studyflow-logo-full.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './css/app.css',
  './css/ai-assistant.css',
  './js/i18n.js',
  './js/recurrence.js',
  './js/storage.js',
  './js/curriculum.js',
  './js/state.js',
  './js/notifications.js',
  './js/scheduler.js',
  './js/charts.js',
  './js/ui/components.js',
  './js/ui/onboarding.js',
  './js/ui/dashboard.js',
  './js/ui/schedule.js',
  './js/ui/tasks.js',
  './js/ui/exams.js',
  './js/ui/pomodoro.js',
  './js/ui/stats.js',
  './js/ui/settings.js',
  './js/ai-assistant.js',
  './js/app.js',
];

const CDN_ASSETS = [
  'https://cdn.jsdelivr.net/npm/chart.js',
];

// ── Install ──────────────────────────────────────────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      // Cache local assets with individual error catch to avoid aborting on one failure
      for (const asset of LOCAL_ASSETS) {
        try {
          await cache.add(asset);
        } catch (err) {
          console.warn('[SW] Could not cache local asset:', asset, err);
        }
      }

      // Cache CDN assets (best-effort)
      for (const url of CDN_ASSETS) {
        try {
          const response = await fetch(url);
          if (response.ok) {
            await cache.put(url, response);
          }
        } catch (err) {
          console.warn('[SW] Could not cache CDN resource:', url, err);
        }
      }

      // Activate immediately without waiting for existing clients to close
      self.skipWaiting();
    })()
  );
});

// ── Activate ─────────────────────────────────────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Delete all caches that don't match the current cache name
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );

      // Take control of all existing clients immediately
      await self.clients.claim();
    })()
  );
});

// ── Fetch ─────────────────────────────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  // Only handle GET requests and skip /api/ proxy endpoints
  if (event.request.method !== 'GET' || event.request.url.includes('/api/')) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      try {
        const networkResponse = await fetch(event.request);
        if (networkResponse.ok) {
          try {
            await cache.put(event.request, networkResponse.clone());
          } catch (err) {
            console.warn('[SW] Could not update cached resource:', event.request.url, err);
          }
        }
        return networkResponse;
      } catch (networkError) {
        const cachedResponse = await cache.match(event.request);
        if (cachedResponse) return cachedResponse;

        if (event.request.mode === 'navigate') {
          const indexResponse = await cache.match(new URL('./index.html', self.registration.scope));
          if (indexResponse) return indexResponse;
        }

        throw networkError;
      }
    })()
  );
});
