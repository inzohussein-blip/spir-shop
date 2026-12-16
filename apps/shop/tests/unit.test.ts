import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { normalizeAr, iqd } from "../src/lib/format"
import { normalizePhone, priceOf, percentOff, totals } from "../src/lib/pricing"
import type { Catalog } from "../src/lib/types"
import { isAutomated } from "../worker/bots"
import { parseOrder } from "../worker/order"

const catalog = JSON.parse(readFileSync(new URL("../data/catalog.json", import.meta.url), "utf8")) as Catalog
const serum = catalog.products.find((p) => p.handle === "vitamin-c-serum")!

describe("prices", () => {
  it("uses the sale price for the first variant and the same percentage for the others", () => {
    expect(priceOf(serum)).toEqual({ now: 20000, was: 25000 })
    expect(priceOf(serum, serum.variants[1])).toEqual({ now: 28000, was: 35000 })
    expect(percentOff(serum)).toBe(20)
  })

  it("adds delivery by province and drops it above the free threshold", () => {
    const one = [{ handle: "vitamin-c-serum", variant: "30ml", qty: 1 }]
    expect(totals(catalog, one, "بغداد")).toMatchObject({ subtotal: 20000, delivery: 5000, total: 25000, count: 1 })
    expect(totals(catalog, one, "البصرة").delivery).toBe(7000)
    const many = [{ handle: "vitamin-c-serum", variant: "30ml", qty: 3 }]
    expect(totals(catalog, many, "البصرة")).toMatchObject({ subtotal: 60000, delivery: 0, total: 60000 })
  })

  it("lists lines whose product or variant no longer exists", () => {
    const t = totals(catalog, [{ handle: "gone", variant: "x", qty: 1 }, { handle: "vitamin-c-serum", variant: "99ml", qty: 1 }])
    expect(t.lines).toHaveLength(0)
    expect(t.missing).toHaveLength(2)
    expect(t.delivery).toBe(0)
  })
})

describe("phone numbers", () => {
  it.each([
    ["07701234567", "07701234567"],
    ["+964 770 123 4567", "07701234567"],
    ["00964-750-123-4567", "07501234567"],
    ["٠٧٨٠١٢٣٤٥٦٧", "07801234567"],
  ])("accepts %s", (input, out) => expect(normalizePhone(input)).toBe(out))

  it.each(["0770123456", "07201234567", "12345678901", ""])("rejects %s", (input) => expect(normalizePhone(input)).toBeNull())
})

describe("text", () => {
  it("formats dinars with Latin digits", () => expect(iqd(25000)).toBe("25,000 د.ع"))
  it("normalises Arabic for search", () => expect(normalizeAr("كريمٌ مرطّب للبشرة")).toBe(normalizeAr("كريم مرطب للبشره")))
})

describe("bot policy on /api", () => {
  const chrome = "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"
  it("lets real browsers through", () => expect(isAutomated(chrome)).toBe(false))
  it.each([null, "", "curl/8.5.0", "python-requests/2.32", "Mozilla/5.0 (compatible; Googlebot/2.1)", "Mozilla/5.0 HeadlessChrome/131.0 Safari/537.36", "okhttp/4.12.0"])(
    "refuses %s",
    (ua) => expect(isAutomated(ua)).toBe(true),
  )
})

describe("order input", () => {
  const good = { name: " سارة  علي ", phone: "+9647701234567", province: "بغداد", address: "الكرادة قرب الجامع", lines: [{ handle: "vitamin-c-serum", variant: "30ml", qty: 2 }] }
  it("cleans a valid order", () => {
    const r = parseOrder(good)
    expect(r.ok && r.order).toMatchObject({ name: "سارة علي", phone: "07701234567", note: "" })
  })
  it.each([
    [{ ...good, phone: "123" }, "رقم الهاتف غير صحيح"],
    [{ ...good, province: "لندن" }, "اختاري المحافظة"],
    [{ ...good, lines: [] }, "السلة فارغة"],
    [{ ...good, lines: [{ handle: "x", variant: "y", qty: 50 }] }, "السلة غير صحيحة"],
    [{ ...good, lines: [{ handle: "x", variant: "y", qty: 1.5 }] }, "السلة غير صحيحة"],
  ])("refuses bad input %#", (input, error) => expect(parseOrder(input)).toEqual({ ok: false, error }))
})
