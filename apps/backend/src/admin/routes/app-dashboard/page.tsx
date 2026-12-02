import { defineRouteConfig } from "@medusajs/admin-sdk"
import { ArrowDownTray, ChartBar } from "@medusajs/icons"
import { Badge, Button, Container, Heading, Table, Text, toast } from "@medusajs/ui"
import { ReactNode, useEffect, useState } from "react"
import { TenantBar } from "../../components/tenant-bar"
import { adminFetch, currentTenantId } from "../../lib/api"

type Status = "placed" | "confirmed" | "shipped" | "delivered" | "canceled"
type Kpi = { value: number; previous: number; change: number | null }
type Analytics = {
  period: { from: string; to: string }
  kpis: { sales: Kpi; orders: Kpi; average_order: Kpi; new_customers: Kpi }
  days: { date: string; sales: number; orders: number }[]
  statuses: Record<Status, number>
  top_products: { product_id: string; title: string; thumbnail: string | null; quantity: number; revenue: number }[]
  top_customers: { name: string; phone: string; orders: number; total: number }[]
  provinces: { province: string; orders: number; sales: number }[]
  latest_orders: { id: string; display_id: number; created_at: string; customer: string; province: string; total: number; status: Status }[]
  low_stock: { variant_id: string; product_id: string; title: string; variant: string; sku: string | null; thumbnail: string | null; available: number }[]
  low_stock_threshold: number
}

const PERIODS = [
  { days: 7, label: "٧ أيام" },
  { days: 30, label: "٣٠ يوم" },
  { days: 90, label: "٣ أشهر" },
  { days: 365, label: "سنة" },
]
const STATUS: Record<Status, { label: string; color: "orange" | "blue" | "purple" | "green" | "grey" }> = {
  placed: { label: "جديد", color: "orange" },
  confirmed: { label: "مؤكد", color: "blue" },
  shipped: { label: "مع المندوب", color: "purple" },
  delivered: { label: "تم التسليم", color: "green" },
  canceled: { label: "ملغى", color: "grey" },
}

const num = (n: number) => new Intl.NumberFormat("ar-IQ").format(Math.round(n))
const iqd = (n: number) => `${num(n)} د.ع`
/** "26/11" for the chart axis */
const axisDay = (d: string) => new Intl.DateTimeFormat("ar-IQ", { day: "numeric", month: "numeric", timeZone: "UTC" }).format(new Date(d))
const shortDay = (d: string) => new Intl.DateTimeFormat("ar-IQ", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d))

function KpiCard({ title, kpi, money }: { title: string; kpi: Kpi; money?: boolean }) {
  const up = (kpi.change ?? 0) >= 0
  return (
    <div className="bg-ui-bg-base flex flex-col gap-2 rounded-lg border p-4">
      <Text size="small" className="text-ui-fg-subtle">{title}</Text>
      <Text className="text-2xl font-semibold" style={{ fontSize: 24 }}>{money ? iqd(kpi.value) : num(kpi.value)}</Text>
      <Text size="xsmall" className="text-ui-fg-subtle">
        {kpi.change == null ? (
          "لا توجد فترة سابقة للمقارنة"
        ) : (
          <>
            <span style={{ color: up ? "#16a34a" : "#dc2626", fontWeight: 600 }} dir="ltr">
              {`${up ? "▲" : "▼"} ${Math.abs(kpi.change)}%`}
            </span>{" "}
            عن الفترة السابقة ({money ? iqd(kpi.previous) : num(kpi.previous)})
          </>
        )}
      </Text>
    </div>
  )
}

/** Sales per day as bars (hand-drawn SVG, no chart library). */
function SalesChart({ days }: { days: Analytics["days"] }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 760
  const H = 220
  const pad = { top: 16, bottom: 28, side: 8 }
  const max = Math.max(1, ...days.map((d) => d.sales))
  const bw = (W - pad.side * 2) / days.length
  const labelEvery = Math.ceil(days.length / 12)
  const h = hover != null ? days[hover] : null
  return (
    <div className="flex flex-col gap-2">
      <Text size="small" className="text-ui-fg-subtle" style={{ minHeight: 20 }}>
        {h ? `${shortDay(h.date)}: ${iqd(h.sales)} · ${num(h.orders)} طلب` : "مرّر على أي يوم لترى تفاصيله"}
      </Text>
      {/* time runs right to left, like the page */}
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="المبيعات اليومية" onMouseLeave={() => setHover(null)}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={0} x2={W} y1={pad.top + (H - pad.top - pad.bottom) * (1 - f)} y2={pad.top + (H - pad.top - pad.bottom) * (1 - f)} stroke="currentColor" strokeOpacity={0.08} />
        ))}
        {days.map((d, i) => {
          const x = W - pad.side - (i + 1) * bw
          const bh = ((H - pad.top - pad.bottom) * d.sales) / max
          return (
            <g key={d.date} onMouseEnter={() => setHover(i)}>
              <rect x={x} y={0} width={bw} height={H} fill="transparent" />
              <rect
                x={x + bw * 0.15}
                y={H - pad.bottom - bh}
                width={bw * 0.7}
                height={Math.max(bh, d.sales ? 2 : 0)}
                rx={Math.min(3, bw * 0.2)}
                fill="#e11d74"
                fillOpacity={hover == null || hover === i ? 0.9 : 0.4}
              />
              {i % labelEvery === 0 ? (
                <text x={x + bw / 2} y={H - 8} fontSize={11} textAnchor="middle" fill="currentColor" fillOpacity={0.55}>
                  {axisDay(d.date)}
                </text>
              ) : null}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    // same look as <Container>, whose children type clashes with this React's ReactNode
    <div className="shadow-elevation-card-rest bg-ui-bg-base flex w-full flex-col gap-3 rounded-lg px-6 py-4" dir="rtl">
      <div className="flex items-center justify-between">
        <Heading level="h2">{title}</Heading>
        {action}
      </div>
      {children}
    </div>
  )
}

const Empty = () => <Text size="small" className="text-ui-fg-subtle">لا توجد بيانات بهذه الفترة</Text>

/**
 * Store dashboard (modelled on Bagisto's): totals against the previous period,
 * daily sales, order statuses, best sellers and customers, provinces, latest
 * orders, products running out, and the period's orders as an Excel file.
 */
const DashboardPage = () => {
  const [days, setDays] = useState(30)
  const [data, setData] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    setLoading(true)
    adminFetch<Analytics>(`/admin/app-analytics?days=${days}`)
      .then(setData)
      .catch((e) => toast.error((e as Error).message))
      .finally(() => setLoading(false))
  }, [days])

  const exportCsv = async () => {
    setExporting(true)
    try {
      const tenant = currentTenantId()
      const res = await fetch(`/admin/app-analytics/export?days=${days}`, {
        credentials: "include",
        headers: tenant ? { "x-tenant-id": tenant } : {},
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const name = /filename="?([^"]+)"?/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "orders.csv"
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement("a")
      a.href = url
      a.download = name
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      toast.error(`تعذّر التصدير: ${(e as Error).message}`)
    } finally {
      setExporting(false)
    }
  }

  const maxProvince = Math.max(1, ...(data?.provinces.map((p) => p.sales) ?? [1]))
  const totalStatuses = data ? Object.values(data.statuses).reduce((a, b) => a + b, 0) : 0

  return (
    <div className="flex flex-col gap-4" dir="rtl">
      <TenantBar />
      <Container className="flex flex-wrap items-center justify-between gap-3" dir="rtl">
        <div className="flex flex-col gap-1">
          <Heading level="h1">لوحة المتجر</Heading>
          <Text size="small" className="text-ui-fg-subtle">الطلبات الملغاة لا تُحسب ضمن المبيعات. الأيام حسب توقيت بغداد.</Text>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PERIODS.map((p) => (
            <Button key={p.days} size="small" variant={p.days === days ? "primary" : "secondary"} onClick={() => setDays(p.days)}>
              {p.label}
            </Button>
          ))}
          <Button size="small" variant="secondary" onClick={exportCsv} isLoading={exporting}>
            <ArrowDownTray />
            تصدير Excel
          </Button>
        </div>
      </Container>

      {!data ? (
        <Container>
          <Text className="text-ui-fg-subtle">{loading ? "جاري التحميل..." : "تعذّر تحميل الأرقام"}</Text>
        </Container>
      ) : (
        <div className="flex flex-col gap-4" style={{ opacity: loading ? 0.6 : 1 }}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard title="المبيعات" kpi={data.kpis.sales} money />
            <KpiCard title="الطلبات" kpi={data.kpis.orders} />
            <KpiCard title="متوسط الطلب" kpi={data.kpis.average_order} money />
            <KpiCard title="زبائن جدد" kpi={data.kpis.new_customers} />
          </div>

          <Section title="المبيعات اليومية">
            <SalesChart days={data.days} />
          </Section>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Section title="حالة الطلبات" action={<Badge size="2xsmall">{`${num(totalStatuses)} طلب`}</Badge>}>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(STATUS) as Status[]).map((s) => (
                  <div key={s} className="flex min-w-[96px] flex-1 flex-col items-center gap-1 rounded-lg border p-3">
                    <Text className="font-semibold" style={{ fontSize: 20 }}>{num(data.statuses[s])}</Text>
                    <Badge size="2xsmall" color={STATUS[s].color}>{STATUS[s].label}</Badge>
                  </div>
                ))}
              </div>
            </Section>

            <Section title="المبيعات حسب المحافظة">
              {data.provinces.length ? (
                <div className="flex flex-col gap-2">
                  {data.provinces.slice(0, 8).map((p) => (
                    <div key={p.province} className="flex items-center gap-3">
                      <Text size="small" className="w-24 shrink-0">{p.province}</Text>
                      <div className="bg-ui-bg-subtle h-2 flex-1 overflow-hidden rounded">
                        <div className="h-2 rounded" style={{ width: `${(p.sales / maxProvince) * 100}%`, background: "#e11d74" }} />
                      </div>
                      <Text size="xsmall" className="text-ui-fg-subtle w-36 shrink-0 text-left">{`${iqd(p.sales)} · ${num(p.orders)}`}</Text>
                    </div>
                  ))}
                </div>
              ) : (
                <Empty />
              )}
            </Section>

            <Section title="الأكثر مبيعاً">
              {data.top_products.length ? (
                <Table>
                  <Table.Header>
                    <Table.Row>
                      <Table.HeaderCell>المنتج</Table.HeaderCell>
                      <Table.HeaderCell>القطع</Table.HeaderCell>
                      <Table.HeaderCell>الإيراد</Table.HeaderCell>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {data.top_products.map((p) => (
                      <Table.Row key={p.product_id}>
                        <Table.Cell>
                          <a href={`/app/products/${p.product_id}`} className="flex items-center gap-2">
                            {p.thumbnail ? <img src={p.thumbnail} alt="" className="h-8 w-8 rounded object-cover" /> : null}
                            <Text size="small">{p.title}</Text>
                          </a>
                        </Table.Cell>
                        <Table.Cell>{num(p.quantity)}</Table.Cell>
                        <Table.Cell>{iqd(p.revenue)}</Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table>
              ) : (
                <Empty />
              )}
            </Section>

            <Section title="أفضل الزبائن">
              {data.top_customers.length ? (
                <Table>
                  <Table.Header>
                    <Table.Row>
                      <Table.HeaderCell>الزبون</Table.HeaderCell>
                      <Table.HeaderCell>الطلبات</Table.HeaderCell>
                      <Table.HeaderCell>المجموع</Table.HeaderCell>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {data.top_customers.map((c) => (
                      <Table.Row key={c.phone}>
                        <Table.Cell>
                          <Text size="small" weight="plus">{c.name || "—"}</Text>
                          <Text size="xsmall" className="text-ui-fg-subtle" dir="ltr" style={{ textAlign: "right" }}>{c.phone}</Text>
                        </Table.Cell>
                        <Table.Cell>{num(c.orders)}</Table.Cell>
                        <Table.Cell>{iqd(c.total)}</Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table>
              ) : (
                <Empty />
              )}
            </Section>
          </div>

          <Section title="آخر الطلبات">
            {data.latest_orders.length ? (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>الطلب</Table.HeaderCell>
                    <Table.HeaderCell>الزبون</Table.HeaderCell>
                    <Table.HeaderCell>المحافظة</Table.HeaderCell>
                    <Table.HeaderCell>المجموع</Table.HeaderCell>
                    <Table.HeaderCell>الحالة</Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {data.latest_orders.map((o) => (
                    <Table.Row key={o.id} className="cursor-pointer" onClick={() => (window.location.href = `/app/orders/${o.id}`)}>
                      <Table.Cell>
                        <Text size="small" weight="plus">{`#${o.display_id}`}</Text>
                        <Text size="xsmall" className="text-ui-fg-subtle">{shortDay(o.created_at)}</Text>
                      </Table.Cell>
                      <Table.Cell>{o.customer || "—"}</Table.Cell>
                      <Table.Cell>{o.province || "—"}</Table.Cell>
                      <Table.Cell>{iqd(o.total)}</Table.Cell>
                      <Table.Cell>
                        <Badge size="2xsmall" color={STATUS[o.status].color}>{STATUS[o.status].label}</Badge>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            ) : (
              <Empty />
            )}
          </Section>

          <Section title="منتجات قاربت على النفاد" action={<Badge size="2xsmall">{`${num(data.low_stock_threshold)} قطع أو أقل`}</Badge>}>
            {data.low_stock.length ? (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>المنتج</Table.HeaderCell>
                    <Table.HeaderCell>النوع</Table.HeaderCell>
                    <Table.HeaderCell>المتوفر</Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {data.low_stock.map((v) => (
                    <Table.Row key={v.variant_id}>
                      <Table.Cell>
                        <a href={`/app/products/${v.product_id}`} className="flex items-center gap-2">
                          {v.thumbnail ? <img src={v.thumbnail} alt="" className="h-8 w-8 rounded object-cover" /> : null}
                          <Text size="small">{v.title}</Text>
                        </a>
                      </Table.Cell>
                      <Table.Cell>{v.variant}</Table.Cell>
                      <Table.Cell>
                        <Badge size="2xsmall" color={v.available <= 0 ? "red" : "orange"}>
                          {v.available <= 0 ? "نفد" : num(v.available)}
                        </Badge>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            ) : (
              <Text size="small" className="text-ui-fg-subtle">كل المنتجات اللي مخزونها متابَع متوفرة بكمية كافية.</Text>
            )}
          </Section>
        </div>
      )}
    </div>
  )
}

export const config = defineRouteConfig({
  label: "لوحة المتجر",
  icon: ChartBar,
  rank: 0,
})

export default DashboardPage
