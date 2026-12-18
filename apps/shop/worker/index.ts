import { totals } from "../src/lib/pricing"
import { adminRoutes } from "./admin"
import { authRoutes, currentUser } from "./auth"
import { isAutomated } from "./bots"
import { liveCatalog, serveData } from "./catalog"
import { type Env, fail, json, readJson, sameOrigin } from "./http"
import { type OrderInput, parseOrder } from "./order"

export type { Env } from "./http"

/**
 * The whole shop is this one Worker. Cloudflare serves the prerendered pages and
 * the app's code without running it; it runs only for:
 *   /api/*   orders, accounts, admin (D1)
 *   /img/*   photos (R2, behind the edge cache)
 *   /data/*  the published catalog (R2, behind the edge cache)
 */
export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname
    if (path.startsWith("/img/")) return image(req, url, env, ctx)
    if (path.startsWith("/data/")) return serveData(req, url, env, ctx)
    if (!path.startsWith("/api/")) return env.ASSETS.fetch(req)

    if (isAutomated(req.headers.get("user-agent"))) return fail("الطلب مرفوض", 403)
    if (req.method !== "GET" && !sameOrigin(req, url)) return fail("الطلب مرفوض", 403)
    try {
      if (path.startsWith("/api/admin/")) return await adminRoutes(req, url, env)
      if (path === "/api/orders" && req.method === "POST") return await placeOrder(req, url, env)
      if (path === "/api/me/orders" && req.method === "GET") return await myOrders(req, env)
      return (await authRoutes(req, url, env)) ?? fail("not found", 404)
    } catch (e) {
      console.error(e)
      return fail("صار خطأ، حاولي مرة ثانية", 500)
    }
  },
  // The shop has no timed jobs. A schedule left over from a deploy (it takes a few
  // minutes to stop) then runs this and ends cleanly instead of counting as an error.
  async scheduled() {},
} satisfies ExportedHandler<Env>

/* ---------- images: R2, behind Cloudflare's cache ---------- */

async function image(req: Request, url: URL, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response(null, { status: 405 })
  const key = decodeURIComponent(url.pathname.slice(5))
  if (!/^[a-z0-9-]+-\d{3,4}\.webp$/.test(key)) return new Response("not found", { status: 404 })
  const cache = caches.default
  const cacheKey = new Request(url.origin + url.pathname)
  const hit = await cache.match(cacheKey)
  if (hit) return hit
  const obj = await env.MEDIA.get(key)
  if (!obj) return new Response("not found", { status: 404, headers: { "cache-control": "public, max-age=300" } })
  const headers = new Headers()
  obj.writeHttpMetadata(headers)
  headers.set("content-type", "image/webp")
  headers.set("etag", obj.httpEtag)
  headers.set("cache-control", "public, max-age=31536000, immutable")
  const res = new Response(obj.body, { headers })
  ctx.waitUntil(cache.put(cacheKey, res.clone()))
  return res
}

/* ---------- orders ---------- */

const orderId = () => {
  const t = Date.now().toString(36).toUpperCase().slice(-5)
  const r = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(4, "0").slice(0, 4)
  return `SP-${t}${r}`
}

async function placeOrder(req: Request, url: URL, env: Env): Promise<Response> {
  const body = await readJson<OrderInput>(req, 16_000)
  if (!body) return fail("طلب غير صحيح")
  const parsed = parseOrder(body)
  if (!parsed.ok) return fail(parsed.error)
  const o = parsed.order

  // Prices come from the published catalog, never from the phone.
  const catalog = await liveCatalog(env, url.origin)
  const t = totals(catalog, o.lines, o.province)
  if (t.missing.length || !t.lines.length) return fail("بعض المنتجات تغيّرت. حدّثي الصفحة وراجعي السلة.", 409)

  const now = Date.now()
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE phone = ?1 AND created_at > ?2").bind(o.phone, now - 10 * 60_000).first<{ n: number }>()
  if ((recent?.n ?? 0) >= 3) return fail("وصلتنا طلبات كثيرة من هذا الرقم. انتظري شوية أو راسلينا.", 429)

  const user = await currentUser(req, env)
  const id = orderId()
  const items = t.lines.map((l) => ({ handle: l.handle, title: l.product.title, variant: l.variant, qty: l.qty, unit: l.unit, image: l.product.images[0] }))
  await env.DB.prepare(
    "INSERT INTO orders (id, created_at, status, name, phone, province, address, note, items, subtotal, delivery, total, catalog_version, user_id) VALUES (?1, ?2, 'new', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
  )
    .bind(id, now, o.name, o.phone, o.province, o.address, o.note, JSON.stringify(items), t.subtotal, t.delivery, t.total, catalog.version, user?.id ?? null)
    .run()
  return json({ id, total: t.total }, 201)
}

async function myOrders(req: Request, env: Env): Promise<Response> {
  const user = await currentUser(req, env)
  if (!user) return fail("سجّلي دخول أولاً", 401)
  const rows = await env.DB.prepare("SELECT id, created_at, status, items, subtotal, delivery, total, province FROM orders WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 50")
    .bind(user.id)
    .all<{ items: string }>()
  return json({ orders: rows.results.map((r) => ({ ...r, items: JSON.parse(r.items) })) })
}
