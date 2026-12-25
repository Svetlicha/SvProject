const CACHE_NAME = 'hotel-discounts-supabase-pwa-sales-cloud-1';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest?v=porcelain-1',
  './assets/supabase-auth.css',
  './assets/theme-porcelain.css?v=sales-1',
  './assets/changes.js?v=changes-1',
  './assets/supabase-state-store.js',
  './assets/supabase-auth.js',
  './assets/xlsx-0.20.3.min.js',
  './assets/nights-report-import.js?v=20261201-1',
  './assets/phone-zoom.js?v=20260905-phone-zoom-1',
  './assets/section-loader.js',
  './assets/algara-prices-v26-lite-data.js',
  './assets/algara-lite-calculator.js',
  './assets/pwa-icon-192.png',
  './assets/pwa-icon-512.png',
  './assets/pwa-icon-maskable-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;
  if (requestUrl.pathname.endsWith('.local.json')) return;

  const needsFreshCopy = event.request.mode === 'navigate' || requestUrl.pathname.includes('/assets/supabase-');

  if (needsFreshCopy) {
    event.respondWith(
      fetch(event.request).then(response => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => {
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return caches.match(event.request);
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
      if (response && response.status === 200 && response.type === 'basic') {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
      }
      return response;
    }))
  );
});
