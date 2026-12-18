import { normalizePhone } from "../src/lib/pricing"
import type { Product } from "../src/lib/types"
import { currentUser, isStaff, type User } from "./auth"
import { draftCatalog, publish, topSold } from "./catalog"
import { type Env, fail, json, readJson, store, text } from "./http"
import { cleanBanners, cleanBrands, cleanCategories, cleanInfo, cleanLook, cleanProduct, cleanSettings, ORDER_STATUSES } from "./validate"

/** /api/admin/*: staff only (admin or owner). Changing staff roles is for the owner. */

const PAGE = 30

type OrderRow = {
  id: string
  created_at: number
  status: string
  name: string
  phone: string
  province: string
  address: string
  note: string
  items: string
  subtotal: number
  delivery: number
  total: number
  admin_note: string
  user_id: number | null
}

const orderOut = (o: OrderRow) => ({ ...o, items: JSON.parse(o.items) })

export async function adminRoutes(req: Request, url: URL, env: Env): Promise<Response> {
  const user = await currentUser(req, env)
  if (!isStaff(user)) return fail("هذي الصفحة للإدارة فقط", user ? 403 : 401)
  const [, , , section, id] = url.pathname.split("/") // ["", "api", "admin", section, id]
  const m = req.method

  if (section === "summary" && m === "GET") return summary(env)

  if (section === "orders") {
    if (!id && m === "GET") {
      const status = url.searchParams.get("status")
      const before = Number(url.searchParams.get("before") ?? 0) || Date.now() + 1
      const q = url.searchParams.get("q")?.trim()
      const phone = q ? normalizePhone(q) : null
      let sql = "SELECT * FROM orders WHERE created_at < ?1"
      const args: (string | number)[] = [before]
      if (status && (ORDER_STATUSES as readonly string[]).includes(status)) (sql += ` AND status = ?${args.length + 1}`), args.push(status)
      if (phone) (sql += ` AND phone = ?${args.length + 1}`), args.push(phone)
      else if (q) (sql += ` AND id = ?${args.length + 1}`), args.push(q.toUpperCase())
      const rows = await env.DB.prepare(`${sql} ORDER BY created_at DESC LIMIT ${PAGE}`).bind(...args).all<OrderRow>()
      return json({ orders: rows.results.map(orderOut), more: rows.results.length === PAGE })
    }
    if (id && m === "PATCH") {
      const body = await readJson<{ status?: string; admin_note?: unknown }>(req)
      if (!body) return fail("طلب غير صحيح")
      const row = await env.DB.prepare("SELECT * FROM orders WHERE id = ?1").bind(id).first<OrderRow>()
      if (!row) return fail("الطلب غير موجود", 404)
      const status = body.status ?? row.status
      if (!(ORDER_STATUSES as readonly string[]).includes(status)) return fail("حالة غير صحيحة")
      const note = body.admin_note === undefined ? row.admin_note : text(body.admin_note, 500)
      await env.DB.prepare("UPDATE orders SET status = ?2, admin_note = ?3, updated_at = ?4 WHERE id = ?1").bind(id, status, note, Date.now()).run()
      return json({ order: orderOut({ ...row, status, admin_note: note }) })
    }
  }

  if (section === "catalog" && m === "GET") {
    const [rows, meta, draft] = await Promise.all([
      env.DB.prepare("SELECT data, status, sort, updated_at FROM products ORDER BY sort, handle").all<{ data: string; status: string; sort: number; updated_at: number }>(),
      env.DB.prepare("SELECT key, value FROM store WHERE key IN ('published_version', 'dirty')").all<{ key: string; value: string }>(),
      draftCatalog(env),
    ])
    const m2 = Object.fromEntries(meta.results.map((r) => [r.key, JSON.parse(r.value)]))
    return json({
      settings: draft.settings,
      categories: draft.categories,
      brands: draft.brands,
      banners: draft.banners,
      look: draft.look ?? null,
      info: draft.info ?? null,
      products: rows.results.map((r) => ({ ...(JSON.parse(r.data) as Product), status: r.status, sort: r.sort, updated_at: r.updated_at })),
      published: m2.published_version ?? null,
      dirty: m2.dirty ?? true,
    })
  }

  if (section === "products" && id) {
    if (m === "PUT") {
      const body = await readJson<Record<string, unknown>>(req)
      if (!body) return fail("طلب غير صحيح")
      const d = await draftCatalog(env)
      const r = cleanProduct({ ...body, handle: id }, { categories: new Set(d.categories.map((c) => c.slug)), brands: new Set(d.brands.map((b) => b.handle)) })
      if (!r.ok) return fail(r.error)
      const status = body.status === "draft" ? "draft" : "active"
      const sort = Number.isInteger(body.sort) ? (body.sort as number) : 0
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO products (handle, data, status, sort, updated_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(handle) DO UPDATE SET data = excluded.data, status = excluded.status, sort = excluded.sort, updated_at = excluded.updated_at",
        ).bind(id, JSON.stringify(r.value), status, sort, Date.now()),
        store.set(env, "dirty", true),
      ])
      return json({ product: { ...r.value, status, sort } })
    }
    if (m === "DELETE") {
      await env.DB.batch([env.DB.prepare("DELETE FROM products WHERE handle = ?1").bind(id), store.set(env, "dirty", true)])
      return json({ ok: true })
    }
  }

  if (section === "store" && m === "PUT") {
    const body = await readJson<Record<string, unknown>>(req)
    if (!body) return fail("طلب غير صحيح")
    const stmts = []
    const checks = { categories: cleanCategories, brands: cleanBrands, banners: cleanBanners, settings: cleanSettings, look: cleanLook, info: cleanInfo } as const
    for (const key of Object.keys(checks) as (keyof typeof checks)[]) {
      if (body[key] === undefined) continue
      const r = checks[key](body[key])
      if (!r.ok) return fail(r.error)
      stmts.push(store.set(env, key, r.value))
    }
    if (body.categories !== undefined) {
      // A category still used by a product cannot be removed.
      const slugs = new Set((body.categories as { slug: string }[]).map((c) => c.slug))
      const used = await env.DB.prepare("SELECT DISTINCT json_extract(data, '$.category') AS c FROM products").all<{ c: string }>()
      const lost = used.results.map((r) => r.c).filter((c) => !slugs.has(c))
      if (lost.length) return fail(`القسم مستخدم بمنتجات: ${lost.join("، ")}`)
    }
    if (body.brands !== undefined) {
      const handles = new Set((body.brands as { handle: string }[]).map((b) => b.handle))
      const used = await env.DB.prepare("SELECT DISTINCT json_extract(data, '$.brand') AS b FROM products WHERE json_extract(data, '$.brand') IS NOT NULL").all<{ b: string }>()
      const lost = used.results.map((r) => r.b).filter((b) => !handles.has(b))
      if (lost.length) return fail(`الماركة مستخدمة بمنتجات: ${lost.join("، ")}`)
    }
    if (!stmts.length) return fail("ماكو شي للحفظ")
    await env.DB.batch([...stmts, store.set(env, "dirty", true)])
    return json({ ok: true })
  }

  // Photos are resized in the admin's browser (WebP, fixed widths) and stored as they are.
  if (section === "images" && id && m === "PUT") {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*-(400|800|1600)\.webp$/.test(id)) return fail("اسم صورة غير صحيح")
    if (Number(req.headers.get("content-length") ?? 0) > 2_000_000) return fail("الصورة كبيرة", 413)
    const bytes = new Uint8Array(await req.arrayBuffer())
    const isWebp = bytes.length > 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
    if (!isWebp || bytes.length > 2_000_000) return fail("الصورة لازم تكون WebP")
    await env.MEDIA.put(id, bytes, { httpMetadata: { contentType: "image/webp", cacheControl: "public, max-age=31536000, immutable" } })
    return json({ key: id }, 201)
  }

  if (section === "publish" && m === "POST") {
    const d = await draftCatalog(env)
    if (!d.products.length) return fail("ماكو منتجات منشورة")
    return json(await publish(env, url.origin))
  }

  if (section === "staff") return staff(req, url, env, user, id)

  return fail("غير موجود", 404)
}

/**
 * Order counts by status; orders and sales for each of the last 14 days (Baghdad time,
 * cancelled left out), so the panel can compare this week with the one before; the
 * best sellers of this week, and cancellations of both weeks.
 */
async function summary(env: Env) {
  const DAY = 86_400_000
  const H3 = 3 * 3_600_000 // Baghdad is UTC+3
  const today = Math.floor((Date.now() + H3) / DAY)
  const since = (today - 13) * DAY - H3
  const weekStart = (today - 6) * DAY - H3
  const [byStatus, perDay, cancelled, top] = await Promise.all([
    env.DB.prepare("SELECT status, COUNT(*) AS n FROM orders GROUP BY status").all<{ status: string; n: number }>(),
    env.DB.prepare(
      "SELECT CAST((created_at + ?2) / 86400000 AS INTEGER) AS d, COUNT(*) AS orders, COALESCE(SUM(total), 0) AS sales FROM orders WHERE created_at >= ?1 AND status != 'cancelled' GROUP BY d",
    )
      .bind(since, H3)
      .all<{ d: number; orders: number; sales: number }>(),
    env.DB.prepare("SELECT SUM(created_at >= ?2) AS week, SUM(created_at < ?2) AS prev FROM orders WHERE created_at >= ?1 AND status = 'cancelled'")
      .bind(since, weekStart)
      .first<{ week: number | null; prev: number | null }>(),
    topSold(env, weekStart, 5),
  ])
  const found = new Map(perDay.results.map((r) => [Number(r.d), r]))
  const all = Array.from({ length: 14 }, (_, i) => {
    const d = today - 13 + i
    return { day: d * DAY, orders: found.get(d)?.orders ?? 0, sales: found.get(d)?.sales ?? 0 }
  })
  const sum = (list: typeof all) => ({ orders: list.reduce((n, d) => n + d.orders, 0), sales: list.reduce((n, d) => n + d.sales, 0) })
  const days = all.slice(7)
  const week = { ...sum(days), today: days[6].orders, yesterday: days[5].orders }
  return json({
    byStatus: Object.fromEntries(byStatus.results.map((r) => [r.status, r.n])),
    week,
    prev: sum(all.slice(0, 7)),
    cancelled: { week: Number(cancelled?.week ?? 0), prev: Number(cancelled?.prev ?? 0) },
    top,
    days,
  })
}

async function staff(req: Request, url: URL, env: Env, user: User, id: string | undefined) {
  if (req.method === "GET") {
    const rows = await env.DB.prepare("SELECT id, name, phone, role FROM users WHERE role IN ('admin', 'owner') ORDER BY role DESC, name").all()
    return json({ staff: rows.results })
  }
  if (user.role !== "owner") return fail("هذا الإجراء للمالك فقط", 403)
  if (req.method === "POST" && !id) {
    // Make an existing customer account a staff member: they sign up in the shop first.
    const body = await readJson<{ phone?: string }>(req)
    const phone = body?.phone ? normalizePhone(body.phone) : null
    if (!phone) return fail("رقم غير صحيح")
    const r = await env.DB.prepare("UPDATE users SET role = 'admin', session_version = session_version + 1 WHERE phone = ?1 AND role = 'customer'").bind(phone).run()
    if (!r.meta.changes) return fail("ماكو حساب زبون بهذا الرقم. خلّيه يسجّل بالمتجر أولاً.", 404)
    return json({ ok: true })
  }
  if (req.method === "DELETE" && id) {
    const r = await env.DB.prepare("UPDATE users SET role = 'customer', session_version = session_version + 1 WHERE id = ?1 AND role = 'admin'").bind(Number(id)).run()
    if (!r.meta.changes) return fail("غير موجود", 404)
    return json({ ok: true })
  }
  return fail("غير موجود", 404)
}
