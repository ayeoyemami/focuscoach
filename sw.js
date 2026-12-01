// Offline support: the app shell is cached at install; the big AI files (wasm + models,
// ~40 MB) are cached the first time a session loads them, so they're never downloaded twice.
const VERSION = "fc-v5";
const SHELL = [
  "./", "index.html", "css/app.css", "js/app.js", "js/coach.js", "js/store.js", "js/vision.js", "js/voices.js",
  "vendor/mediapipe/vision_bundle.js", "manifest.webmanifest",
  "icons/apple-touch-icon.png", "icons/favicon.png", "icons/icon-192.png", "icons/icon-512.png",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  const isShell = req.mode === "navigate" || /\.(html|css|js|mjs|webmanifest)$/.test(new URL(req.url).pathname);
  if (isShell) {
    // network first so updates show up, cache as the offline fallback
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match("index.html"))));
  } else {
    // models, wasm, icons: cache first (they never change for a given version)
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    })));
  }
});
