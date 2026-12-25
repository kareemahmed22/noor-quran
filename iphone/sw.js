/* Noor PWA service worker — offline after first load */
const CACHE = 'noor-pwa-3.70-v1';
const CORE = [
  './', './index.html', './manifest.webmanifest', './pwa-shim.js',
  './quran.js', './hisn.js', './hadith.js', './hadith-extra.js', './tafsir.js', './tafsir2.js', './asbab.js',
  './fonts/amiri.ttf', './fonts/amiri-bold.ttf', './fonts/scheherazade.ttf',
  './fonts/scheherazade-bold.ttf', './fonts/ui.ttf', './fonts/ui-bold.ttf',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Voice clips + adhan: cache-first, fill cache on first play (keeps install light)
  if (url.origin === self.location.origin) {
    e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(hit => {
      const net = fetch(e.request).then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
  }
  // Recitation CDN: network, cache what was played for offline replay
  else if (url.hostname.endsWith('islamic.network') || url.hostname==='cdn.aladhan.com' || url.hostname==='upload.wikimedia.org' || url.hostname==='www.hisnmuslim.com') {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res && (res.ok || res.type === 'opaque')) {
        const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    })));
  }
});
