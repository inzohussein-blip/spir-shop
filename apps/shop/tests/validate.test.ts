import { describe, expect, it } from "vitest"
import { cleanBanners, cleanCategories, cleanInfo, cleanLook, cleanProduct, cleanSettings } from "../worker/validate"
import { DEFAULT_LOOK, HOME_BLOCKS, lookCss, lookOf } from "../src/lib/look"
import { channels, EMPTY_INFO } from "../src/lib/info"
import { blocks } from "../src/lib/info-texts"

const known = { categories: new Set(["skincare"]), brands: new Set(["cerave"]) }
const base = { handle: "rose-balm", title: "بلسم ورد", description: "", category: "skincare", brand: "cerave", variants: [{ title: "10ml", price: 9000 }], images: ["rose-balm-ab12c"] }

describe("product from the admin panel", () => {
  it("keeps a valid product", () => {
    const r = cleanProduct({ ...base, sale: 7000, new: true, swatches: { "10ml": "#AA3355", other: "#000000" } }, known)
    expect(r).toEqual({ ok: true, value: { ...base, sale: 7000, new: true, swatches: { "10ml": "#aa3355" } } })
  })
  it.each([
    [{ handle: "Rose Balm" }, "الرابط"],
    [{ category: "nope" }, "القسم"],
    [{ brand: "nope" }, "الماركة"],
    [{ variants: [] }, "نوع"],
    [{ variants: [{ title: "a", price: 1 }, { title: "a", price: 2 }] }, "مكرر"],
    [{ variants: [{ title: "a", price: 1.5 }] }, "سعر"],
    [{ sale: 9000 }, "الخصم"],
    [{ images: [] }, "صورة"],
    [{ images: ["../etc/passwd"] }, "صور"],
    [{ rating: 7, reviews: 3 }, "التقييم"],
    [{ rating: 4.5 }, "عدد التقييمات"],
  ])("refuses %o", (change, word) => {
    const r = cleanProduct({ ...base, ...change }, known)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.error).toContain(word)
  })
})

it("keeps usage and a rating", () => {
  const r = cleanProduct({ ...base, usage: " ضعيه مساءً ", rating: 4.66, reviews: 12 }, known)
  expect(r).toEqual({ ok: true, value: { ...base, usage: "ضعيه مساءً", rating: 4.7, reviews: 12 } })
})

describe("store settings", () => {
  it("accepts free delivery in Baghdad", () =>
    expect(cleanSettings({ delivery: { baghdad: 0, other: 7000 }, freeDeliveryOver: 50000 })).toEqual({ ok: true, value: { delivery: { baghdad: 0, other: 7000 }, freeDeliveryOver: 50000 } }))
  it("keeps delivery days and the offers end", () =>
    expect(cleanSettings({ delivery: { baghdad: 5000, other: 7000 }, freeDeliveryOver: 50000, deliveryDays: { baghdad: "1-2", other: "3" }, saleEndsAt: 1_800_000_000_000 })).toEqual({
      ok: true,
      value: { delivery: { baghdad: 5000, other: 7000 }, freeDeliveryOver: 50000, deliveryDays: { baghdad: "1-2", other: "3" }, saleEndsAt: 1_800_000_000_000 },
    }))
  it("refuses words as delivery days", () => expect(cleanSettings({ delivery: { baghdad: 1, other: 1 }, freeDeliveryOver: 1, deliveryDays: { baghdad: "يومين", other: "3" } }).ok).toBe(false))
  it("refuses negative fees", () => expect(cleanSettings({ delivery: { baghdad: -1, other: 7000 }, freeDeliveryOver: 1 }).ok).toBe(false))
  it("refuses duplicate categories", () => expect(cleanCategories([{ slug: "a", title: "x" }, { slug: "a", title: "y" }]).ok).toBe(false))
  it("refuses banner links to other sites", () => expect(cleanBanners([{ image: "banner-x1", link: "https://evil.example" }]).ok).toBe(false))
})

describe("store look", () => {
  const good = { ...DEFAULT_LOOK, name: "LANA", nameAr: "لانا" }
  it("keeps a valid look", () => {
    const r = cleanLook(good)
    expect(r.ok && r.value.name).toBe("LANA")
  })
  it("needs both names and hex colours", () => {
    expect(cleanLook({ ...good, nameAr: "" }).ok).toBe(false)
    expect(cleanLook({ ...good, accent: "red" }).ok).toBe(false)
  })
  it("refuses unknown choices and repeated home sections", () => {
    expect(cleanLook({ ...good, icons: "huge" }).ok).toBe(false)
    expect(cleanLook({ ...good, home: [{ id: "best", on: true }, { id: "best", on: false }] }).ok).toBe(false)
    expect(cleanLook({ ...good, home: [{ id: "nope", on: true }] }).ok).toBe(false)
  })
  it("adds missing home sections after the saved order", () => {
    const l = lookOf({ look: { ...good, home: [{ id: "best", on: true }] } })
    expect(l.home[0]).toEqual({ id: "best", on: true })
    expect(l.home).toHaveLength(HOME_BLOCKS.length)
  })
  it("writes light and dark colours", () => {
    const css = lookCss(good)
    expect(css).toMatch(/:root\[data-theme="?dark"?\]/)
    expect(css).toContain(good.accent)
  })
})

describe("store info and pages", () => {
  it("keeps contact details and cleans phone numbers", () => {
    const r = cleanInfo({ whatsapp: "+964 770 123 4567", instagram: "@spir.iq", pages: { privacy: " نص " } })
    expect(r.ok && r.value.whatsapp).toBe("07701234567")
    expect(r.ok && r.value.pages).toEqual({ privacy: "نص" })
  })
  it("refuses bad numbers, emails and links", () => {
    expect(cleanInfo({ phone: "12345" }).ok).toBe(false)
    expect(cleanInfo({ email: "not-an-email" }).ok).toBe(false)
    expect(cleanInfo({ instagram: "javascript:alert(1)" }).ok).toBe(false)
  })
  it("drops unknown pages", () => {
    const r = cleanInfo({ pages: { nope: "x", terms: "y" } })
    expect(r.ok && r.value.pages).toEqual({ terms: "y" })
  })
  it("splits a page into headings, paragraphs and lists", () => {
    expect(blocks("## عنوان\nسطر\n\n- أ\n- ب")).toEqual([
      { kind: "h", text: "عنوان" },
      { kind: "p", text: "سطر" },
      { kind: "ul", items: ["أ", "ب"] },
    ])
  })
  it("links a WhatsApp number internationally", () => {
    const wa = channels({ ...EMPTY_INFO, whatsapp: "07701234567" }, "طلب SP-1")[0]
    expect(wa.href).toBe("https://wa.me/9647701234567?text=%D8%B7%D9%84%D8%A8%20SP-1")
  })
})
