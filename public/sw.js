/* Service worker — dare-2-truth-v1.12. Network-first for HTML (and other
   same-origin GETs) so a new version is never stuck behind a cache;
   /api/* and /health are NEVER cached or intercepted. Cache is only
   an offline fallback and is versioned: old caches are deleted on
   activate. */
'use strict';
var CACHE = 'dare-2-truth-v1.12';
self.addEventListener('install', function (e) {
  e.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') === 0 || url.pathname === '/health') return;
  if (req.headers.get('range')) return; /* video seeking: straight to network */
  var isHtml = req.mode === 'navigate' || url.pathname === '/' ||
    /\.html$/.test(url.pathname);
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok && !/\.mp4$/.test(url.pathname)) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); })
          .catch(function () {});
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        if (isHtml) return caches.match('/');
        return Response.error();
      });
    })
  );
});
