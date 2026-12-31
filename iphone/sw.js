/* Noor PWA service worker — offline after first load.
   4.02: the app shell (navigation, index.html, pwa-shim.js) is
   network-first so a published fix reaches a stuck user on the
   next open instead of being trapped behind cache-first; the
   cache is only the offline fallback. Big data files stay
   cache-first with background refresh. */
const CACHE = 'noor-pwa-4.03-v1';
const CORE = [
  './', './index.html', './manifest.webmanifest', './pwa-shim.js',
  './quran.js', './hisn.js', './hadith.js', './hadith-extra.js', './tafsir.js', './tafsir2.js', './asbab.js',
  './fonts/amiri.ttf', './fonts/amiri-bold.ttf', './fonts/scheherazade.ttf',
  './fonts/scheherazade-bold.ttf', './fonts/ui.ttf', './fonts/ui-bold.ttf',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './dhikr/subhanallah.mp3', './dhikr/alhamdulillah.mp3', './dhikr/allahuakbar.mp3',
  './dhikr/lailaha.mp3', './dhikr/astaghfirullah.mp3', './dhikr/salawat.mp3',
  './dhikr/subhanallah-wa-bihamdih.mp3', './dhikr/hawqala.mp3'
];
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(CORE.map(u =>
        fetch(u, {cache: 'reload'}).then(res => { if (res && res.ok) return c.put(u, res); }).catch(() => {})
      )))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const hadOld = keys.some(k => k !== CACHE && k !== 'noor-tawashih-v1');
    await Promise.all(keys.filter(k => k !== CACHE && k !== 'noor-tawashih-v1').map(k => caches.delete(k)));
    await self.clients.claim();
    /* 4.02: a page still running the old shell has no update
       listener of its own, so navigate it once to the fresh
       shell. Only on a real upgrade (an old cache existed),
       never on first install. Data in localStorage is kept. */
    if (hadOld) {
      const wins = await self.clients.matchAll({type: 'window'});
      for (const w of wins) { try { w.navigate(w.url).catch(() => {}); } catch (err) {} }
    }
  })());
});
function isShell(url, req) {
  return req.mode === 'navigate' ||
    /(^|\/)(index\.html|pwa-shim\.js|manifest\.webmanifest)$/.test(url.pathname) ||
    url.pathname.endsWith('/iphone/') || url.pathname.endsWith('/iphone');
}
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === self.location.origin) {
    if (isShell(url, e.request)) {
      // Network-first: a published fix wins on the next open.
      e.respondWith(
        fetch(e.request, {cache: 'no-cache'}).then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(e.request, copy));
          }
          return res;
        }).catch(() => caches.match(e.request, {ignoreSearch: true})
          .then(hit => hit || caches.match('./index.html')))
      );
      return;
    }
    e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(hit => {
      const net = fetch(e.request).then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
  }
  // Recitation CDN: network, cache what was played for offline replay
  else if (url.hostname.endsWith('islamic.network') || url.hostname==='cdn.aladhan.com' || url.hostname==='upload.wikimedia.org' ||
           url.hostname==='www.hisnmuslim.com') {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res && (res.ok || res.type === 'opaque')) {
        const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    })));
  }
});
