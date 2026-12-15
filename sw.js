// Service Worker: Netzwerk zuerst (immer neueste Version), ohne Netz aus dem Cache.
// Daten-Anfragen an Supabase werden nie zwischengespeichert.
// VERSION bei jeder Änderung erhöhen (tools/bump-version.mjs), damit Geräte das Update bemerken.
const VERSION = '2026.12.15-2';
const CACHE = 'vokabeln-' + VERSION;
const SHELL = [
  './', 'index.html', 'css/style.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png',
  'fonts/nunito-latin.woff2', 'vendor/supabase.js',
  'js/main.js', 'js/store.js', 'js/kid.js', 'js/parent.js', 'js/stats.js', 'js/check.js', 'js/util.js',
  'js/config.js', 'js/demo.js', 'js/account.js', 'js/icons.js', 'js/fx.js', 'js/privacy.js', 'js/version.js', 'js/install.js', 'js/games.js', 'js/testdate.js',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(new Request(req, { cache: 'no-cache' }))
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
