/* رادار طلا و دلار: app-shell service worker.
   index.html is network-first; the local css/js and icons are served from cache and refreshed in the background.
   Anything on another origin (every price API, fonts, CDNs) is never intercepted and never cached. */
const CACHE = "radar-tala-v1";
const SHELL = [
  "./",
  "index.html",
  "hark.css",
  "hark-hero.css",
  "hark-charts.css",
  "hark.js",
  "chart.js",
  "datalabels.js",
  "hark-charts.js",
  "manifest.webmanifest",
  "icon.svg",
  "icon-maskable.svg",
  "icon-192.png",
  "icon-512.png",
];
const SHELL_URLS = new Set(SHELL.map((p) => new URL(p, self.registration.scope).href));
const INDEX_URL = new URL("index.html", self.registration.scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.allSettled(SHELL.map((p) => cache.add(new Request(p, { cache: "reload" })))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // APIs and CDNs: straight to the network, never cached
  const clean = url.origin + url.pathname;
  const isPage = req.mode === "navigate" || clean === INDEX_URL || clean === self.registration.scope;

  if (isPage) {
    // network-first for the page, so a new daily build shows as soon as it is online
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(INDEX_URL, copy));
          }
          return res;
        })
        .catch(() => caches.match(INDEX_URL).then((r) => r || caches.match(self.registration.scope)))
    );
    return;
  }

  if (!SHELL_URLS.has(clean)) return; // anything else same-origin: not cached

  // shell assets: cache first, refreshed in the background
  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(clean).then((hit) => {
        const update = fetch(req)
          .then((res) => {
            if (res && res.ok) cache.put(clean, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit || update;
      })
    )
  );
});
