// Leomund's Tiny Hut service worker: keeps the app's own files (code, styles, fonts, icons, dice textures)
// on the device, so screens open faster and the app starts quicker the next time.
// Pages and data are not stored here (they are private and live). The one exception is /offline: it draws sheets the player saved on their own device (localStorage), so it and its scripts are kept.
const CACHE = "tiny-hut-static-v3";
const OFFLINE = "/offline"; // shown when a page can't load without internet
const STATIC = /^\/(_next\/static\/|icons\/|apple-icon|icon\.svg|favicon\.ico)/;

// The offline page draws saved character sheets (app/offline), so it needs its own code too: keep the page
// and every script and style it loads. Done when the worker installs and each time a sheet is saved for offline.
async function keepOffline() {
  const cache = await caches.open(CACHE);
  const res = await fetch(new Request(OFFLINE, { cache: "reload" }));
  if (!res.ok) return;
  const html = await res.clone().text();
  await cache.put(OFFLINE, res);
  const files = [...new Set([...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&")))];
  await Promise.all(files.map(async (f) => { if (!(await cache.match(f))) { const r = await fetch(f); if (r.ok) await cache.put(f, r); } }));
}

self.addEventListener("install", (event) => {
  event.waitUntil(keepOffline().catch(() => {}));
  self.skipWaiting();
});
let lastKeep = 0;
self.addEventListener("message", (event) => {
  if (event.data?.type !== "refresh-offline" || Date.now() - lastKeep < 10 * 60 * 1000) return; // at most every 10 minutes
  lastKeep = Date.now();
  event.waitUntil?.(keepOffline().catch(() => {}));
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // a page that can't load (no internet): the offline page instead of the browser's error
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(async () => (await caches.match(OFFLINE)) || Response.error()));
    return;
  }
  if (url.origin !== self.location.origin || !STATIC.test(url.pathname)) return;
  // These files have the version in their name, so a stored copy is always right: use it, else download and keep it.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && res.type === "basic") cache.put(req, res.clone()).catch(() => {});
    return res;
  })());
});
