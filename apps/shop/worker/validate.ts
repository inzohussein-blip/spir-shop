import { HOME_BLOCKS } from "../src/lib/look"
import { PAGES } from "../src/lib/info"
import { normalizePhone } from "../src/lib/pricing"
import type { Banner, Brand, Category, HomeBlock, Info, Look, PageId, Product, Settings } from "../src/lib/types"

/** Checks and cleans what the admin panel sends. Pure: unit-tested directly. */

type R<T> = { ok: true; value: T } | { ok: false; error: string }

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "")
const slug = (v: unknown) => (typeof v === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length <= 60 ? v : null)
const money = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 && (v as number) <= 100_000_000 ? (v as number) : null)
export const imageKey = (v: unknown) => (typeof v === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length <= 80 ? v : null)

export function cleanProduct(input: Record<string, unknown>, known: { categories: Set<string>; brands: Set<string> }): R<Product> {
  const handle = slug(input.handle)
  if (!handle) return { ok: false, error: "الرابط (handle) حروف إنكليزية صغيرة وأرقام وشرطات فقط" }
  const title = str(input.title, 120)
  if (title.length < 2) return { ok: false, error: "اكتب اسم المنتج" }
  const description = str(input.description, 2000)
  const category = str(input.category, 60)
  if (!known.categories.has(category)) return { ok: false, error: "اختر القسم" }
  const brand = input.brand ? str(input.brand, 60) : null
  if (brand && !known.brands.has(brand)) return { ok: false, error: "الماركة غير موجودة" }
  if (!Array.isArray(input.variants) || !input.variants.length || input.variants.length > 30) return { ok: false, error: "أضف نوع واحد على الأقل مع السعر" }
  const variants = []
  const seen = new Set<string>()
  for (const v of input.variants as Record<string, unknown>[]) {
    const t = str(v?.title, 40)
    const price = money(v?.price)
    if (!t || !price) return { ok: false, error: "كل نوع يحتاج اسم وسعر صحيح" }
    if (seen.has(t)) return { ok: false, error: `النوع "${t}" مكرر` }
    seen.add(t)
    variants.push({ title: t, price })
  }
  let sale: number | undefined
  if (input.sale !== undefined && input.sale !== null && input.sale !== "") {
    const s = money(input.sale)
    if (!s || s >= variants[0].price) return { ok: false, error: "سعر الخصم لازم يكون أقل من سعر النوع الأول" }
    sale = s
  }
  let swatches: Record<string, string> | undefined
  if (input.swatches && typeof input.swatches === "object") {
    swatches = {}
    for (const [k, c] of Object.entries(input.swatches as Record<string, unknown>)) {
      if (seen.has(k) && typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)) swatches[k] = c.toLowerCase()
    }
    if (!Object.keys(swatches).length) swatches = undefined
  }
  if (!Array.isArray(input.images) || !input.images.length) return { ok: false, error: "أضف صورة واحدة على الأقل" }
  const images = (input.images as unknown[]).map(imageKey)
  if (images.some((i) => !i) || images.length > 10) return { ok: false, error: "صور غير صحيحة" }
  const product: Product = { handle, title, description, category, brand, variants, images: images as string[] }
  if (sale) product.sale = sale
  if (swatches) product.swatches = swatches
  if (input.new === true) product.new = true
  const usage = str(input.usage, 1500)
  if (usage) product.usage = usage
  if (input.rating !== undefined && input.rating !== null && input.rating !== "") {
    const rating = Math.round(Number(input.rating) * 10) / 10
    const reviews = Number(input.reviews)
    if (!(rating >= 1 && rating <= 5)) return { ok: false, error: "التقييم من 1 إلى 5" }
    if (!Number.isInteger(reviews) || reviews < 1 || reviews > 1_000_000) return { ok: false, error: "اكتب عدد التقييمات مع التقييم" }
    product.rating = rating
    product.reviews = reviews
  }
  return { ok: true, value: product }
}

export function cleanCategories(v: unknown): R<Category[]> {
  if (!Array.isArray(v) || !v.length || v.length > 40) return { ok: false, error: "قائمة الأقسام غير صحيحة" }
  const out: Category[] = []
  for (const c of v as Record<string, unknown>[]) {
    const s = slug(c?.slug)
    const title = str(c?.title, 60)
    if (!s || !title) return { ok: false, error: "كل قسم يحتاج رابط واسم" }
    if (out.some((x) => x.slug === s)) return { ok: false, error: `القسم ${s} مكرر` }
    out.push({ slug: s, title })
  }
  return { ok: true, value: out }
}

export function cleanBrands(v: unknown): R<Brand[]> {
  if (!Array.isArray(v) || v.length > 200) return { ok: false, error: "قائمة الماركات غير صحيحة" }
  const out: Brand[] = []
  for (const b of v as Record<string, unknown>[]) {
    const h = slug(b?.handle)
    const title = str(b?.title, 60)
    if (!h || !title) return { ok: false, error: "كل ماركة تحتاج رابط واسم" }
    if (out.some((x) => x.handle === h)) return { ok: false, error: `الماركة ${h} مكررة` }
    out.push({ handle: h, title, origin: str(b?.origin, 60) })
  }
  return { ok: true, value: out }
}

export function cleanBanners(v: unknown): R<Banner[]> {
  if (!Array.isArray(v) || v.length > 10) return { ok: false, error: "البانرات غير صحيحة" }
  const out: Banner[] = []
  for (const b of v as Record<string, unknown>[]) {
    const image = imageKey(b?.image)
    const link = str(b?.link, 200)
    if (!image) return { ok: false, error: "كل بانر يحتاج صورة" }
    if (link && !link.startsWith("/")) return { ok: false, error: "رابط البانر لازم يبدأ بـ /" }
    out.push({ image, title: str(b?.title, 80), subtitle: str(b?.subtitle, 120), link: link || "/" })
  }
  return { ok: true, value: out }
}

const days = (v: unknown) => (typeof v === "string" && /^\d{1,2}(-\d{1,2})?$/.test(v.trim()) ? v.trim() : null)

export function cleanSettings(v: unknown): R<Settings> {
  const s = (v ?? {}) as { delivery?: { baghdad?: unknown; other?: unknown }; freeDeliveryOver?: unknown; deliveryDays?: { baghdad?: unknown; other?: unknown }; saleEndsAt?: unknown }
  const baghdad = s.delivery?.baghdad === 0 ? 0 : money(s.delivery?.baghdad)
  const other = s.delivery?.other === 0 ? 0 : money(s.delivery?.other)
  const free = money(s.freeDeliveryOver)
  if (baghdad === null || other === null || !free) return { ok: false, error: "أسعار التوصيل غير صحيحة" }
  const value: Settings = { delivery: { baghdad, other }, freeDeliveryOver: free }
  if (s.deliveryDays) {
    const b = days(s.deliveryDays.baghdad)
    const o = days(s.deliveryDays.other)
    if (!b || !o) return { ok: false, error: "مدة التوصيل تُكتب أرقام مثل 1-2" }
    value.deliveryDays = { baghdad: b, other: o }
  }
  if (s.saleEndsAt !== undefined && s.saleEndsAt !== null && s.saleEndsAt !== "") {
    const t = Number(s.saleEndsAt)
    if (!Number.isInteger(t) || t < 1_600_000_000_000 || t > 4_000_000_000_000) return { ok: false, error: "تاريخ نهاية العروض غير صحيح" }
    value.saleEndsAt = t
  }
  return { ok: true, value }
}

const color = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null)
const oneOf = <T extends string>(v: unknown, list: readonly T[]) => (list.includes(v as T) ? (v as T) : null)

export function cleanLook(v: unknown): R<Look> {
  const l = (v ?? {}) as Record<string, unknown>
  const name = str(l.name, 24)
  const nameAr = str(l.nameAr, 40)
  if (!name || !nameAr) return { ok: false, error: "اكتب اسم المتجر بالحروف اللاتينية والعربية" }
  const accent = color(l.accent)
  const accent2 = color(l.accent2)
  if (!accent || !accent2) return { ok: false, error: "الألوان تُكتب مثل #e8336d" }
  const buttons = oneOf(l.buttons, ["dark", "accent", "gradient"] as const)
  const radius = oneOf(l.radius, ["sharp", "soft", "round"] as const)
  const icons = oneOf(l.icons, ["thin", "regular", "bold"] as const)
  const indicator = oneOf(l.indicator, ["pill", "filled", "line"] as const)
  const mode = oneOf(l.mode, ["light", "dark", "auto"] as const)
  if (!buttons || !radius || !icons || !indicator || !mode) return { ok: false, error: "اختيارات الشكل غير صحيحة" }
  if (!Array.isArray(l.home)) return { ok: false, error: "ترتيب الصفحة الرئيسية غير صحيح" }
  const ids = HOME_BLOCKS.map((b) => b.id)
  const home: { id: HomeBlock; on: boolean }[] = []
  for (const h of l.home as Record<string, unknown>[]) {
    const id = oneOf(h?.id, ids)
    if (!id || home.some((x) => x.id === id)) return { ok: false, error: "ترتيب الصفحة الرئيسية غير صحيح" }
    home.push({ id, on: h.on !== false })
  }
  return { ok: true, value: { name, nameAr, tagline: str(l.tagline, 160), accent, accent2, buttons, radius, icons, indicator, mode, tints: l.tints !== false, home } }
}

/** Contact details and page texts. Empty fields are allowed: they are just not shown. */
export function cleanInfo(v: unknown): R<Info> {
  const i = (v ?? {}) as Record<string, unknown>
  const phoneOf = (x: unknown, label: string): R<string> => {
    const t = str(x, 30)
    if (!t) return { ok: true, value: "" }
    const p = normalizePhone(t)
    return p ? { ok: true, value: p } : { ok: false, error: `رقم ${label} لازم يكون عراقي مثل 07701234567` }
  }
  const phone = phoneOf(i.phone, "الهاتف")
  if (!phone.ok) return phone
  const whatsapp = phoneOf(i.whatsapp, "الواتساب")
  if (!whatsapp.ok) return whatsapp
  const email = str(i.email, 120)
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "البريد الإلكتروني غير صحيح" }
  const social: Record<string, string> = {}
  for (const k of ["instagram", "facebook", "tiktok", "telegram"]) {
    const t = str(i[k], 200)
    if (t && (/\s/.test(t) || (/^[a-z]+:/i.test(t) && !/^https:\/\//.test(t)))) return { ok: false, error: "حسابات التواصل تُكتب اسم مستخدم أو رابط يبدأ بـ https://" }
    social[k] = t
  }
  const pages: Partial<Record<PageId, string>> = {}
  const rawPages = (i.pages ?? {}) as Record<string, unknown>
  for (const p of PAGES) {
    const t = typeof rawPages[p.id] === "string" ? (rawPages[p.id] as string).replace(/\r/g, "").trim().slice(0, 12000) : ""
    if (t) pages[p.id] = t
  }
  return {
    ok: true,
    value: { phone: phone.value, whatsapp: whatsapp.value, email, instagram: social.instagram, facebook: social.facebook, tiktok: social.tiktok, telegram: social.telegram, address: str(i.address, 200), hours: str(i.hours, 120), pages },
  }
}

export const ORDER_STATUSES = ["new", "confirmed", "shipped", "delivered", "cancelled"] as const
