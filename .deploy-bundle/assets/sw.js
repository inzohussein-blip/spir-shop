/* Spir service worker: the device answers almost every request itself.
 * - code (/assets), images and the versioned catalog: cache-first, never asked again
 * - pages: cache-first; dropped when the catalog changes or a new build ships
 * - /api and /data/version.json: always the network
 * BUILD is replaced by scripts/after-build.mjs, so each deploy installs a new worker. */
const BUILD = "efc3d0dcfa"
const PAGES = `pages-${BUILD}`
const STATIC = "static-v1"
const IMAGES = "images-v1"
const MAX_IMAGES = 400

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.add("/")).then(() => self.skipWaiting()))
})

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("pages-") && k !== PAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener("message", (e) => {
  if (e.data?.type !== "catalog-changed") return
  e.waitUntil(
    (async () => {
      await caches.delete(PAGES)
      const c = await caches.open(STATIC)
      for (const req of await c.keys()) if (new URL(req.url).pathname === "/data/catalog.json") await c.delete(req)
    })(),
  )
})

async function cacheFirst(req, name, opts) {
  const cache = await caches.open(name)
  const hit = await cache.match(req, opts)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok || res.type === "opaque") {
    await cache.put(req, res.clone())
    if (name === IMAGES) trim(cache)
  }
  return res
}

async function trim(cache) {
  const keys = await cache.keys()
  for (let i = 0; i < keys.length - MAX_IMAGES; i++) await cache.delete(keys[i])
}

async function page(req) {
  const url = new URL(req.url)
  const cache = await caches.open(PAGES)
  const key = url.origin + url.pathname
  const hit = await cache.match(key)
  if (hit) return hit
  try {
    const res = await fetch(req)
    if (res.ok && res.headers.get("content-type")?.includes("text/html")) await cache.put(key, res.clone())
    return res
  } catch {
    return (await cache.match(url.origin + "/")) ?? Response.error()
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request
  if (req.method !== "GET") return
  const url = new URL(req.url)
  const same = url.origin === self.location.origin
  if (same && (url.pathname.startsWith("/api/") || url.pathname === "/data/version.json" || url.pathname === "/sw.js")) return
  if (req.mode === "navigate" && same) return e.respondWith(page(req))
  if (same && url.pathname.startsWith("/assets/")) return e.respondWith(cacheFirst(req, STATIC))
  if (same && url.pathname === "/data/catalog.json") return e.respondWith(cacheFirst(req, STATIC))
  if (req.destination === "image" || (same && /^\/(img|m)\//.test(url.pathname))) return e.respondWith(cacheFirst(req, IMAGES))
})
