// Network first, falling back to cache, so the planner opens offline.
const CACHE = 'planner-v34';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon.svg', './css/tokens.css', './css/components.css', './css/planner.css', './css/tour.css', './js/core.js', './js/ui.js', './js/scene.js', './js/commute.js', './js/trip.js', './js/ai.js', './js/agent.js', './js/calendar.js', './js/tasks.js', './js/tour.js', './js/app.js', './icons/icon-192.png', './icons/icon-512.png',
  './sync-config.js', './maps-config.js', './calendar-config.js', './ai-config.js', './sync.js', './vendor/firebase.js', './vendor/ical.js'];
// Only the app's own files and its fonts are cached. Sign-in and Firestore traffic (which streams
// over long-lived GET requests) goes straight to the network.
const CACHEABLE = new Set([self.location.origin, 'https://fonts.googleapis.com', 'https://fonts.gstatic.com']);
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});
// Drop caches from older versions.
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (!CACHEABLE.has(url.origin) || url.pathname.startsWith('/__/')) return;
  // The app's own files skip the browser's HTTP cache (GitHub Pages lets it keep them for 10 minutes) and
  // check with the server every time, so a refresh after a deploy shows the new version straight away.
  // Unchanged files come back as a cheap 304. A navigation request can't be copied with options, hence the URL.
  const own = url.origin === self.location.origin;
  e.respondWith(
    (own ? fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(e.request)).then(r => {
      if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })
      .then(r => r || (e.request.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
