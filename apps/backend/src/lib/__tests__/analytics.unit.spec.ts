/// <reference types="jest" />
import { AnalyticsOrder, baghdadDay, computeAnalytics, ordersCsv, periodOf } from "../analytics"

const order = (o: Partial<AnalyticsOrder> & { created_at: string }): AnalyticsOrder => ({
  id: `order_${Math.random()}`,
  display_id: 1,
  total: 10000,
  status: "placed",
  customer: { name: "زينب", phone: "07700000001" },
  province: "بغداد",
  items: [{ product_id: "prod_a", title: "سيروم", thumbnail: null, quantity: 1, unit_price: 10000 }],
  ...o,
})

// Wednesday 2026-12-02 12:00 in Baghdad
const NOW = new Date("2026-12-02T09:00:00.000Z")

describe("periodOf", () => {
  it("covers the last N Baghdad days and the same length before", () => {
    const p = periodOf(7, NOW)
    // Baghdad midnight is 21:00 UTC the day before
    expect(p.from.toISOString()).toBe("2026-11-25T21:00:00.000Z")
    expect(p.previousFrom.toISOString()).toBe("2026-11-18T21:00:00.000Z")
    expect(p.to).toBe(NOW)
  })

  it("keeps the number of days between 1 and 366", () => {
    expect(periodOf(0, NOW).from.toISOString()).toBe(periodOf(30, NOW).from.toISOString())
    expect(periodOf(5000, NOW).from.getTime()).toBe(periodOf(366, NOW).from.getTime())
  })
})

describe("baghdadDay", () => {
  it("puts a late-evening UTC order on the next Baghdad day", () => {
    expect(baghdadDay("2026-12-01T22:30:00.000Z")).toBe("2026-12-02")
    expect(baghdadDay("2026-12-01T20:30:00.000Z")).toBe("2026-12-01")
  })
})

describe("computeAnalytics", () => {
  const period = periodOf(7, NOW)
  const orders = [
    order({ created_at: "2026-12-02T06:00:00.000Z", total: 30000, customer: { name: "زينب", phone: "0770A" } }),
    order({ created_at: "2026-12-01T22:30:00.000Z", total: 20000, province: "البصرة", customer: { name: "علي", phone: "0770B" }, status: "delivered", items: [{ product_id: "prod_b", title: "عطر", thumbnail: null, quantity: 3, unit_price: 6000 }] }),
    order({ created_at: "2026-11-30T10:00:00.000Z", total: 50000, status: "canceled", customer: { name: "سارة", phone: "0770C" } }),
    // previous period
    order({ created_at: "2026-11-20T10:00:00.000Z", total: 25000, customer: { name: "علي", phone: "0770B" } }),
  ]
  const a = computeAnalytics(orders, period)

  it("counts sales and orders without canceled orders, with the change against the previous period", () => {
    expect(a.kpis.sales).toEqual({ value: 50000, previous: 25000, change: 100 })
    expect(a.kpis.orders).toEqual({ value: 2, previous: 1, change: 100 })
    expect(a.kpis.average_order.value).toBe(25000)
  })

  it("counts a customer as new only in the period of their first order", () => {
    // 0770A and 0770C first ordered this period; 0770B already ordered before
    expect(a.kpis.new_customers.value).toBe(2)
    expect(a.kpis.new_customers.previous).toBe(1)
  })

  it("buckets sales per Baghdad day, every day of the period included", () => {
    expect(a.days).toHaveLength(7)
    expect(a.days.at(-1)).toEqual({ date: "2026-12-02", sales: 50000, orders: 2 })
    expect(a.days.find((d) => d.date === "2026-11-30")).toEqual({ date: "2026-11-30", sales: 0, orders: 0 })
  })

  it("lists statuses, best sellers, best customers and provinces", () => {
    expect(a.statuses).toEqual({ placed: 1, confirmed: 0, shipped: 0, delivered: 1, canceled: 1 })
    expect(a.top_products[0]).toMatchObject({ title: "عطر", quantity: 3, revenue: 18000 })
    expect(a.top_customers.map((c) => c.phone)).toEqual(["0770A", "0770B"])
    expect(a.provinces.map((p) => p.province)).toEqual(["بغداد", "البصرة"])
    expect(a.latest_orders).toHaveLength(3)
  })

  it("has no percent change when there is nothing to compare with", () => {
    const empty = computeAnalytics([orders[0]], period)
    expect(empty.kpis.sales.change).toBeNull()
  })
})

describe("ordersCsv", () => {
  it("starts with a byte order mark and quotes cells with commas or quotes", () => {
    const csv = ordersCsv([order({ created_at: "2026-12-02T06:00:00.000Z", customer: { name: 'نور "الهدى", علي', phone: "0770" } })])
    expect(csv.startsWith("﻿")).toBe(true)
    expect(csv).toContain('"نور ""الهدى"", علي"')
    expect(csv.split("\r\n")[0]).toContain("رقم الطلب")
  })
})
