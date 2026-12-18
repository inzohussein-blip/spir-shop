import type { Catalog, Product } from "../src/lib/types"
import { type Env, store } from "./http"

/**
 * The editable catalog lives in D1. "Publish" turns it into one JSON file on R2
 * (catalog/<version>.json) and moves the pointer (catalog/version.json). The app
 * reads those through /data/*, cached at Cloudflare's edge, so shoppers never
 * cause a database read.
 */

const VERSION_KEY = "catalog/version.json"
const VERSION_TTL = 60 // seconds the edge keeps /data/version.json

export async function draftCatalog(env: Env): Promise<Omit<Catalog, "version">> {
  const [rows, meta] = await Promise.all([
    env.DB.prepare("SELECT data FROM products WHERE status = 'active' ORDER BY sort, handle").all<{ data: string }>(),
    env.DB.prepare("SELECT key, value FROM store WHERE key IN ('categories', 'brands', 'banners', 'settings', 'look', 'info')").all<{ key: string; value: string }>(),
  ])
  const m = Object.fromEntries(meta.results.map((r) => [r.key, JSON.parse(r.value)]))
  return {
    settings: m.settings,
    categories: m.categories ?? [],
    brands: m.brands ?? [],
    banners: m.banners ?? [],
    ...(m.look ? { look: m.look } : {}),
    ...(m.info ? { info: m.info } : {}),
    products: rows.results.map((r) => JSON.parse(r.data) as Product),
  }
}

async function hash(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 10)
}

const DAY = 86_400_000

/** Product handles by pieces sold, cancelled orders left out. Read from the orders' item lists. */
export async function topSold(env: Env, since: number, limit: number): Promise<{ handle: string; title: string; qty: number }[]> {
  const rows = await env.DB.prepare(
    "SELECT json_extract(j.value, '$.handle') AS handle, MAX(json_extract(j.value, '$.title')) AS title, SUM(json_extract(j.value, '$.qty')) AS qty FROM orders, json_each(orders.items) AS j WHERE orders.created_at >= ?1 AND orders.status != 'cancelled' GROUP BY handle ORDER BY qty DESC, handle LIMIT ?2",
  )
    .bind(since, limit)
    .all<{ handle: string; title: string; qty: number }>()
  return rows.results.map((r) => ({ ...r, qty: Number(r.qty) }))
}

export async function publish(env: Env, origin: string): Promise<{ version: string; products: number }> {
  const draft = await draftCatalog(env)
  if (!draft.settings) throw new Error("no settings")
  // "الأكثر مبيعاً": real sales of the last 30 days, fixed into the file at publish time.
  const live = new Set(draft.products.map((p) => p.handle))
  const best = (await topSold(env, Date.now() - 30 * DAY, 20)).map((r) => r.handle).filter((h) => live.has(h)).slice(0, 10)
  const body = best.length ? { ...draft, bestSellers: best } : draft
  const version = await hash(JSON.stringify(body))
  await env.MEDIA.put(`catalog/${version}.json`, JSON.stringify({ version, ...body }), { httpMetadata: { contentType: "application/json" } })
  await env.MEDIA.put(VERSION_KEY, JSON.stringify({ catalog: version }), { httpMetadata: { contentType: "application/json" } })
  await env.DB.batch([store.set(env, "published_version", version), store.set(env, "dirty", false)])
  await caches.default.delete(new Request(`${origin}/data/version.json`))
  return { version, products: body.products.length }
}

/** /data/version.json and /data/catalog.json: the published catalog, or the one built into the site. */
export async function serveData(req: Request, url: URL, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response(null, { status: 405 })
  const cache = caches.default

  if (url.pathname === "/data/version.json") {
    const key = new Request(`${url.origin}/data/version.json`)
    const hit = await cache.match(key)
    if (hit) return browserNoCache(hit)
    const obj = await env.MEDIA.get(VERSION_KEY)
    if (!obj) return env.ASSETS.fetch(req)
    const res = new Response(obj.body, { headers: { "content-type": "application/json", "cache-control": `public, max-age=${VERSION_TTL}` } })
    ctx.waitUntil(cache.put(key, res.clone()))
    return browserNoCache(res)
  }

  if (url.pathname === "/data/catalog.json") {
    const v = url.searchParams.get("v") ?? ""
    if (/^[0-9a-f]{10}$/.test(v)) {
      const key = new Request(`${url.origin}/data/catalog.json?v=${v}`)
      const hit = await cache.match(key)
      if (hit) return hit
      const obj = await env.MEDIA.get(`catalog/${v}.json`)
      if (obj) {
        const res = new Response(obj.body, { headers: { "content-type": "application/json", "cache-control": "public, max-age=31536000, immutable" } })
        ctx.waitUntil(cache.put(key, res.clone()))
        return res
      }
    }
    // Unknown version: the site's own copy, not cached for long, so a later publish is picked up.
    const res = await env.ASSETS.fetch(new Request(`${url.origin}/data/catalog.json`))
    return new Response(res.body, { status: res.status, headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } })
  }

  return env.ASSETS.fetch(req)
}

function browserNoCache(res: Response) {
  const out = new Response(res.body, res)
  out.headers.set("cache-control", "no-cache")
  return out
}

/** The catalog shoppers see right now: prices for orders come from here. */
export async function liveCatalog(env: Env, origin: string): Promise<Catalog> {
  const v = await store.get<string>(env, "published_version")
  if (v) {
    const obj = await env.MEDIA.get(`catalog/${v}.json`)
    if (obj) return obj.json<Catalog>()
  }
  return (await env.ASSETS.fetch(new Request(`${origin}/data/catalog.json`))).json<Catalog>()
}
