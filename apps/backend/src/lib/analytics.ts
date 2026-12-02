/**
 * Store statistics for the dashboard (admin web and the manager app), modelled
 * on Bagisto's dashboard: totals with the change against the previous period
 * of the same length, sales per day, orders per status, best sellers, best
 * customers, sales per province, latest orders. Canceled orders don't count
 * as sales. Days are Baghdad days (UTC+3, no daylight saving).
 */

export const BAGHDAD_OFFSET_MS = 3 * 3600 * 1000

export type OrderStatus = "placed" | "confirmed" | "shipped" | "delivered" | "canceled"

export type AnalyticsOrder = {
  id: string
  display_id: number
  created_at: string
  total: number
  status: OrderStatus
  customer: { name: string; phone: string }
  province: string
  items: { product_id: string | null; title: string; thumbnail: string | null; quantity: number; unit_price: number }[]
}

export type Period = { from: Date; to: Date; previousFrom: Date }

/** The last `days` Baghdad days up to now, and the same length just before. */
export function periodOf(days: number, now = new Date()): Period {
  const d = Math.min(Math.max(Math.round(days) || 30, 1), 366)
  // start of today in Baghdad, expressed in UTC
  const local = new Date(now.getTime() + BAGHDAD_OFFSET_MS)
  local.setUTCHours(0, 0, 0, 0)
  const startToday = new Date(local.getTime() - BAGHDAD_OFFSET_MS)
  const from = new Date(startToday.getTime() - (d - 1) * 86400000)
  const previousFrom = new Date(from.getTime() - d * 86400000)
  return { from, to: now, previousFrom }
}

/** Baghdad calendar day of a timestamp, "YYYY-MM-DD". */
export const baghdadDay = (iso: string | Date) => new Date(new Date(iso).getTime() + BAGHDAD_OFFSET_MS).toISOString().slice(0, 10)

const change = (value: number, previous: number) => ({
  value,
  previous,
  // percent change; null when there is nothing to compare with
  change: previous ? Math.round(((value - previous) / previous) * 1000) / 10 : null,
})

const counted = (o: AnalyticsOrder) => o.status !== "canceled"

export function computeAnalytics(orders: AnalyticsOrder[], period: Period) {
  const inRange = (o: AnalyticsOrder, from: Date, to: Date) => {
    const t = new Date(o.created_at).getTime()
    return t >= from.getTime() && t < to.getTime()
  }
  const current = orders.filter((o) => inRange(o, period.from, new Date(period.to.getTime() + 1)))
  const previous = orders.filter((o) => inRange(o, period.previousFrom, period.from))
  const sales = (list: AnalyticsOrder[]) => list.filter(counted).reduce((s, o) => s + o.total, 0)
  const orderCount = (list: AnalyticsOrder[]) => list.filter(counted).length
  const avg = (list: AnalyticsOrder[]) => (orderCount(list) ? Math.round(sales(list) / orderCount(list)) : 0)

  // a customer is new when their first order (by phone) falls in the period
  const firstSeen = new Map<string, number>()
  for (const o of orders) {
    if (!o.customer.phone) continue
    const t = new Date(o.created_at).getTime()
    if (!firstSeen.has(o.customer.phone) || t < firstSeen.get(o.customer.phone)!) firstSeen.set(o.customer.phone, t)
  }
  const newCustomers = (from: Date, to: Date) =>
    [...firstSeen.values()].filter((t) => t >= from.getTime() && t < to.getTime()).length

  // sales and orders for every day of the period, zero days included
  const days: { date: string; sales: number; orders: number }[] = []
  for (let t = period.from.getTime(); t <= period.to.getTime(); t += 86400000) {
    days.push({ date: baghdadDay(new Date(t)), sales: 0, orders: 0 })
  }
  const byDay = new Map(days.map((d) => [d.date, d]))
  for (const o of current.filter(counted)) {
    const d = byDay.get(baghdadDay(o.created_at))
    if (d) {
      d.sales += o.total
      d.orders += 1
    }
  }

  const statuses: Record<OrderStatus, number> = { placed: 0, confirmed: 0, shipped: 0, delivered: 0, canceled: 0 }
  for (const o of current) statuses[o.status] += 1

  const products = new Map<string, { product_id: string; title: string; thumbnail: string | null; quantity: number; revenue: number }>()
  const customers = new Map<string, { name: string; phone: string; orders: number; total: number }>()
  const provinces = new Map<string, { province: string; orders: number; sales: number }>()
  for (const o of current.filter(counted)) {
    for (const i of o.items) {
      const key = i.product_id ?? i.title
      const p = products.get(key) ?? { product_id: key, title: i.title, thumbnail: i.thumbnail, quantity: 0, revenue: 0 }
      p.quantity += i.quantity
      p.revenue += i.quantity * i.unit_price
      products.set(key, p)
    }
    if (o.customer.phone) {
      const c = customers.get(o.customer.phone) ?? { name: o.customer.name, phone: o.customer.phone, orders: 0, total: 0 }
      c.orders += 1
      c.total += o.total
      customers.set(o.customer.phone, c)
    }
    const name = o.province || "غير محددة"
    const pr = provinces.get(name) ?? { province: name, orders: 0, sales: 0 }
    pr.orders += 1
    pr.sales += o.total
    provinces.set(name, pr)
  }

  return {
    period: { from: period.from.toISOString(), to: period.to.toISOString(), previous_from: period.previousFrom.toISOString() },
    kpis: {
      sales: change(sales(current), sales(previous)),
      orders: change(orderCount(current), orderCount(previous)),
      average_order: change(avg(current), avg(previous)),
      new_customers: change(newCustomers(period.from, new Date(period.to.getTime() + 1)), newCustomers(period.previousFrom, period.from)),
    },
    days,
    statuses,
    top_products: [...products.values()].sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue).slice(0, 5),
    top_customers: [...customers.values()].sort((a, b) => b.total - a.total).slice(0, 5),
    provinces: [...provinces.values()].sort((a, b) => b.sales - a.sales),
    latest_orders: [...current]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 8)
      .map((o) => ({ id: o.id, display_id: o.display_id, created_at: o.created_at, customer: o.customer.name, province: o.province, total: o.total, status: o.status })),
  }
}

export type Analytics = ReturnType<typeof computeAnalytics>

/** CSV (with a byte order mark so Excel reads Arabic correctly) of the period's orders. */
export function ordersCsv(orders: AnalyticsOrder[]) {
  const STATUS_AR: Record<OrderStatus, string> = { placed: "جديد", confirmed: "مؤكد", shipped: "مع المندوب", delivered: "تم التسليم", canceled: "ملغى" }
  const cell = (v: string | number) => {
    const s = String(v ?? "")
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const rows = [
    ["رقم الطلب", "التاريخ", "الزبون", "الهاتف", "المحافظة", "المنتجات", "عدد القطع", "المجموع (د.ع)", "الحالة"],
    ...orders.map((o) => [
      o.display_id,
      baghdadDay(o.created_at),
      o.customer.name,
      o.customer.phone,
      o.province,
      o.items.map((i) => `${i.title} × ${i.quantity}`).join(" | "),
      o.items.reduce((n, i) => n + i.quantity, 0),
      o.total,
      STATUS_AR[o.status],
    ]),
  ]
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n"
}
