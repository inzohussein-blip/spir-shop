import type { CartLine, Catalog, Product, Variant } from "./types"

/**
 * Prices and order totals. Used by the app (cart) and by the Worker, which
 * recomputes every order from the catalog and never trusts prices sent by a phone.
 */

export const PROVINCES = [
  "بغداد", "البصرة", "نينوى", "أربيل", "السليمانية", "دهوك", "كركوك", "النجف", "كربلاء", "بابل",
  "الأنبار", "ديالى", "صلاح الدين", "واسط", "ذي قار", "ميسان", "المثنى", "القادسية", "حلبجة",
] as const

const round250 = (n: number) => Math.round(n / 250) * 250

/** Fraction off for a product on sale (0 when not on sale). */
export function discountOf(p: Product): number {
  const base = p.variants[0]?.price ?? 0
  if (!p.sale || !base || p.sale >= base) return 0
  return 1 - p.sale / base
}

/** Current price of a variant, and the old price when on sale. */
export function priceOf(p: Product, v: Variant = p.variants[0]): { now: number; was: number | null } {
  const off = discountOf(p)
  if (!off) return { now: v.price, was: null }
  return { now: v === p.variants[0] ? p.sale! : round250(v.price * (1 - off)), was: v.price }
}

/** Whole percent off, for the "-20%" badge. */
export const percentOff = (p: Product) => Math.round(discountOf(p) * 100)

export type PricedLine = CartLine & { product: Product; variantObj: Variant; unit: number; was: number | null; total: number }

export type Totals = { lines: PricedLine[]; subtotal: number; delivery: number; total: number; count: number; missing: CartLine[] }

/** Totals of a cart against the catalog. Lines whose product or variant is gone are listed in `missing`. */
export function totals(catalog: Catalog, cart: CartLine[], province?: string): Totals {
  const byHandle = new Map(catalog.products.map((p) => [p.handle, p]))
  const lines: PricedLine[] = []
  const missing: CartLine[] = []
  for (const line of cart) {
    const product = byHandle.get(line.handle)
    const variantObj = product?.variants.find((v) => v.title === line.variant)
    const qty = Math.floor(line.qty)
    if (!product || !variantObj || !(qty >= 1)) {
      missing.push(line)
      continue
    }
    const { now, was } = priceOf(product, variantObj)
    lines.push({ ...line, qty, product, variantObj, unit: now, was, total: now * qty })
  }
  const subtotal = lines.reduce((s, l) => s + l.total, 0)
  const count = lines.reduce((s, l) => s + l.qty, 0)
  const fee = province === "بغداد" ? catalog.settings.delivery.baghdad : catalog.settings.delivery.other
  const delivery = !lines.length || subtotal >= catalog.settings.freeDeliveryOver ? 0 : fee
  return { lines, subtotal, delivery, total: subtotal + delivery, count, missing }
}

/** Iraqi mobile number as 07XXXXXXXXX, or null. Accepts +964 / 00964 and spaces. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[\s\-()]/g, "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
  const local = digits.replace(/^(\+|00)964/, "0")
  return /^07[3-9]\d{8}$/.test(local) ? local : null
}
