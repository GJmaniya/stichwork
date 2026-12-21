const cacheName = "stitchworks-assets-v2:" + self.registration.scope;
const files = ["css/styles.css", "js/app.js", "js/challan.js", "js/install.js", "manifest.webmanifest", ...[180, 192, 512].map(n => "icons/stitchworks-" + n + ".png")];
const urls = new Set(files.map(file => new URL(file, self.registration.scope).href));

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)));
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || !urls.has(event.request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(event.request);
      if (response.ok) await cache.put(event.request, response.clone());
      return response;
    } catch (error) {
      const saved = await cache.match(event.request);
      if (saved) return saved;
      throw error;
    }
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.delete("stitchworks-shell-v1:" + self.registration.scope));
});
