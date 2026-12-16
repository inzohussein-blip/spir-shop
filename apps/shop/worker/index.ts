import { normalizePhone, PROVINCES, totals } from "../src/lib/pricing"
import type { CartLine, Catalog } from "../src/lib/types"
import { isAutomated } from "./bots"

/**
 * The Worker runs only for /api/* and /img/*. Every page, script, style and the
 * catalog are static files that Cloudflare serves without invoking it.
 */
export interface Env {
  ASSETS: Fetcher
  MEDIA: R2Bucket
  DB?: D1Database
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } })

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url)
    if (url.pathname.startsWith("/img/")) return image(req, url, env, ctx)
    if (url.pathname.startsWith("/api/")) {
      if (isAutomated(req.headers.get("user-agent"))) return json({ error: "forbidden" }, 403)
      if (url.pathname === "/api/orders") return req.method === "POST" ? placeOrder(req, url, env) : json({ error: "method" }, 405)
      return json({ error: "not found" }, 404)
    }
    return env.ASSETS.fetch(req)
  },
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

type OrderInput = { name?: unknown; phone?: unknown; province?: unknown; address?: unknown; note?: unknown; lines?: unknown }

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "")

export function parseOrder(body: OrderInput): { ok: true; order: { name: string; phone: string; province: string; address: string; note: string; lines: CartLine[] } } | { ok: false; error: string } {
  const name = text(body.name, 80)
  const phone = typeof body.phone === "string" ? normalizePhone(body.phone) : null
  const province = text(body.province, 30)
  const address = text(body.address, 300)
  const note = text(body.note, 300)
  if (name.length < 2) return { ok: false, error: "اكتبي الاسم" }
  if (!phone) return { ok: false, error: "رقم الهاتف غير صحيح" }
  if (!(PROVINCES as readonly string[]).includes(province)) return { ok: false, error: "اختاري المحافظة" }
  if (address.length < 4) return { ok: false, error: "اكتبي العنوان بالتفصيل" }
  if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 30) return { ok: false, error: "السلة فارغة" }
  const lines: CartLine[] = []
  for (const l of body.lines as Record<string, unknown>[]) {
    const qty = Number(l?.qty)
    if (typeof l?.handle !== "string" || typeof l?.variant !== "string" || !Number.isInteger(qty) || qty < 1 || qty > 20) return { ok: false, error: "السلة غير صحيحة" }
    lines.push({ handle: l.handle, variant: l.variant, qty })
  }
  return { ok: true, order: { name, phone, province, address, note, lines } }
}

const orderId = () => {
  const t = Date.now().toString(36).toUpperCase().slice(-5)
  const r = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(4, "0").slice(0, 4)
  return `SP-${t}${r}`
}

async function placeOrder(req: Request, url: URL, env: Env): Promise<Response> {
  const origin = req.headers.get("origin")
  if (origin && origin !== url.origin) return json({ error: "forbidden" }, 403)
  if (!req.headers.get("content-type")?.includes("application/json")) return json({ error: "bad request" }, 400)
  if (Number(req.headers.get("content-length") ?? 0) > 16_000) return json({ error: "too large" }, 413)
  if (!env.DB) return json({ error: "الطلبات تفتح قريباً. تقدرين تراسلينا على واتساب." }, 503)

  const parsed = parseOrder(await req.json<OrderInput>().catch(() => ({})))
  if (!parsed.ok) return json({ error: parsed.error }, 400)
  const o = parsed.order

  // Prices come from the published catalog, never from the phone.
  const catalog = await (await env.ASSETS.fetch(new Request(url.origin + "/data/catalog.json"))).json<Catalog>()
  const t = totals(catalog, o.lines, o.province)
  if (t.missing.length || !t.lines.length) return json({ error: "بعض المنتجات تغيّرت. حدّثي الصفحة وراجعي السلة." }, 409)

  const now = Date.now()
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE phone = ?1 AND created_at > ?2").bind(o.phone, now - 10 * 60_000).first<{ n: number }>()
  if ((recent?.n ?? 0) >= 3) return json({ error: "وصلتنا طلبات كثيرة من هذا الرقم. انتظري شوية أو راسلينا." }, 429)

  const id = orderId()
  const items = t.lines.map((l) => ({ handle: l.handle, title: l.product.title, variant: l.variant, qty: l.qty, unit: l.unit }))
  await env.DB.prepare(
    "INSERT INTO orders (id, created_at, status, name, phone, province, address, note, items, subtotal, delivery, total, catalog_version) VALUES (?1, ?2, 'new', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
  )
    .bind(id, now, o.name, o.phone, o.province, o.address, o.note, JSON.stringify(items), t.subtotal, t.delivery, t.total, catalog.version)
    .run()
  return json({ id, total: t.total }, 201)
}
