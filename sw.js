/* NOOR service worker · the lamp that works offline.
   Pages: network first, cached copy when the road is dark.
   Assets: cached first, refreshed quietly behind the scenes.
   APIs and other origins are never intercepted. */
var V = "noor-v126";  // bump this on EVERY release that changes an asset. Assets are served cache-first below, so a reader who does not get a new cache name keeps the old file for a whole visit.
var CORE = [
  "/", "/quran", "/prophets", "/arabic", "/pillars", "/school", "/madrasa", "/kids", "/begin", "/donate", "/unseen", "/sermon", "/soul",
  "/family","/protection","/dictionary","/ask","/mizan","/zh","/ja","/ko", "/heroes", "/stories/", "/feedback", "/masjid/", "/ramadan", "/hajj", "/hajj-plan", "/eid",
  /* the entries name the files as the pages ask for them, query string and all:
     the cache is matched on the whole address, so a ?v= that moves on a page and
     not here is a miss, and a miss is a fetch on a dark road */
  "/assets/tw.css?v=51", "/assets/atlas.css?v=18", "/assets/atlas-rooms.css?v=18", "/assets/atlas-legible.css?v=18",
  "/assets/noor2.css?v=18", "/assets/noor2.js?v=18",
  "/noor-fx.js?v=18", "/noor-ink.js?v=2", "/sponsor.js?v=86", "/prophets-data.js", "/madrasa-data.js",
  /* The motion libraries and their loader are no longer deployed (see
     .vercelignore): no page called them, and a precache entry for a file
     that is not there is a failed fetch on every install. */
  "/assets/noor-ask.js?v=4", "/assets/noor-ask.css?v=4", "/assets/questions.json",
  "/assets/noor-hijri.js?v=1", "/assets/noor-ramadan.js?v=1", "/assets/noor-ramadan.css?v=2", "/assets/noor-overrides.js?v=1",
  "/assets/brand/mark.svg", "/assets/brand/mark-192.png", "/assets/brand/mark-512.png",
  "/manifest.webmanifest"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(V).then(function (c) {
      /* best-effort precache: one missing file must not break install */
      return Promise.all(CORE.map(function (u) {
        return c.add(u).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;          /* fonts, audio, Stripe: straight through */
  if (url.pathname.indexOf("/api/") === 0) return;     /* live endpoints: never cached here */

  var isHTML = req.mode === "navigate" || (req.headers.get("accept") || "").indexOf("text/html") !== -1;
  if (isHTML) {
    /* pages: fresh when possible, remembered when not */
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(V).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) { return hit || caches.match("/"); });
      })
    );
    return;
  }
  /* static assets: instant from cache, quietly refreshed */
  e.respondWith(
    caches.match(req).then(function (hit) {
      var refresh = fetch(req).then(function (res) {
        if (res && res.ok) { var copy = res.clone(); caches.open(V).then(function (c) { c.put(req, copy); }); }
        return res;
      }).catch(function () { return hit; });
      return hit || refresh;
    })
  );
});
