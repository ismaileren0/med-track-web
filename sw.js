/* Çevrimdışı açılış. Önce ağ denenir; böylece yeni sürüm yayınlanınca kullanıcı eski sayfada kalmaz. */
var DEPO = 'medtrack-2';
var DOSYALAR = ['./', 'index.html', 'css/app.css', 'js/tema.js', 'js/data.js', 'js/core.js', 'js/ai.js', 'js/app.js',
  'manifest.webmanifest', 'icons/logo.svg', 'icons/icon-192.png', 'fonts/atkinson-next-latin.woff2', 'fonts/atkinson-next-latin-ext.woff2'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(DEPO).then(function (c) { return c.addAll(DOSYALAR); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (l) {
    return Promise.all(l.filter(function (k) { return k.indexOf('medtrack-') === 0 && k !== DEPO; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok) { var k = r.clone(); e.waitUntil(caches.open(DEPO).then(function (c) { return c.put(e.request, k); })); }
    return r;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true }).then(function (r) { return r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()); });
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (l) { return l.length ? l[0].focus() : self.clients.openWindow('./'); }));
});
