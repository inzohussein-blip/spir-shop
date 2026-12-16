import { describe, expect, it } from "vitest"
import { cleanBanners, cleanCategories, cleanProduct, cleanSettings } from "../worker/validate"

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
