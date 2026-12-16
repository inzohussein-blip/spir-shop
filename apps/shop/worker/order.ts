import { normalizePhone, PROVINCES } from "../src/lib/pricing"
import type { CartLine } from "../src/lib/types"

/** Checks and cleans an order sent by the app. Pure: no Workers APIs, so it is unit-tested directly. */

export type OrderInput = { name?: unknown; phone?: unknown; province?: unknown; address?: unknown; note?: unknown; lines?: unknown }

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
