import { useEffect, useState } from "preact/hooks"
import { api, dateAr, type Me } from "../lib/api"
import { Img, SkeletonLines } from "../components/ui"
import { iqd } from "../lib/format"
import { discountOf } from "../lib/pricing"
import type { AdminCatalog } from "./Admin"
import type { Order } from "./Orders"

export type Summary = {
  byStatus: Record<string, number>
  week: { orders: number; sales: number; today: number; yesterday: number }
  /** the 7 days before this week */
  prev: { orders: number; sales: number }
  cancelled: { week: number; prev: number }
  top: { handle: string; title: string; qty: number }[]
  days: { day: number; orders: number; sales: number }[]
}

/** "↑ 12% عن الأسبوع الماضي": up is good unless `lowerIsBetter`. `than` is "أمس" or "الأسبوع الماضي". */
function Trend({ now, before, than, lowerIsBetter }: { now: number; before: number; than: string; lowerIsBetter?: boolean }) {
  if (!before && !now) return null
  if (!before) return <span class={lowerIsBetter ? "trend down" : "trend up"}>{`↑ ${than} كان ٠`}</span>
  const pct = Math.round(((now - before) / before) * 100)
  if (!pct) return <span class="trend same">{`نفس ${than}`}</span>
  const good = lowerIsBetter ? pct < 0 : pct > 0
  return <span class={good ? "trend up" : "trend down"}>{`${pct > 0 ? "↑" : "↓"} ${Math.abs(pct)}٪ عن ${than}`}</span>
}

const weekday = new Intl.DateTimeFormat("ar-IQ", { weekday: "short", timeZone: "Asia/Baghdad" })

/** The panel's first screen: what needs doing now, then how the week went. */
export function Dashboard({ me, catalog, onPublish, publishing }: { me: Me; catalog: AdminCatalog | null; onPublish: () => void; publishing: boolean }) {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [fresh, setFresh] = useState<Order[] | null>(null)
  useEffect(() => {
    api<Summary>("/api/admin/summary").then(setSummary).catch(() => {})
    api<{ orders: Order[] }>("/api/admin/orders?status=new")
      .then((r) => setFresh(r.orders.slice(0, 5)))
      .catch(() => setFresh([]))
  }, [])

  const waiting = summary?.byStatus.new ?? 0
  const toShip = summary?.byStatus.confirmed ?? 0
  const top = Math.max(1, ...(summary?.days.map((d) => d.sales) ?? [1]))
  const products = catalog?.products ?? []
  const drafts = products.filter((p) => p.status === "draft").length
  const onSale = products.filter((p) => discountOf(p) > 0).length

  return (
    <section class="dash">
      <h1 class="dash-hello">{`أهلاً ${me.name.split(" ")[0]}`}</h1>

      {catalog?.dirty ? (
        <div class="callout">
          <div>
            <strong>عندك تعديلات غير منشورة</strong>
            <p class="muted small">الزبائن يشوفون النسخة القديمة لحد ما تنشرها.</p>
          </div>
          <button class="btn small-btn" onClick={onPublish} disabled={publishing}>
            {publishing ? "جاري النشر…" : "انشر الآن"}
          </button>
        </div>
      ) : null}

      <div class="kpis kpis-4">
        <a href="#orders" class={waiting ? "hot" : ""}>
          <strong>{summary ? waiting : <span class="skel skel-num" />}</strong>
          <span>طلبات تنتظر التأكيد</span>
        </a>
        <a href="#orders/confirmed">
          <strong>{summary ? toShip : <span class="skel skel-num" />}</strong>
          <span>جاهزة للإرسال</span>
        </a>
        <div>
          <strong>{summary ? summary.week.today : <span class="skel skel-num" />}</strong>
          <span>طلبات اليوم</span>
          {summary ? <Trend now={summary.week.today} before={summary.week.yesterday} than="أمس" /> : null}
        </div>
        <div>
          <strong>{summary ? iqd(summary.week.sales) : <span class="skel skel-num" />}</strong>
          <span>{`مبيعات ٧ أيام (${summary?.week.orders ?? 0} طلب)`}</span>
          {summary ? <Trend now={summary.week.sales} before={summary.prev.sales} than="الأسبوع الماضي" /> : null}
        </div>
      </div>

      {summary ? (
        <div class="panel">
          <div class="panel-head">
            <h2>المبيعات هذا الأسبوع</h2>
          </div>
          <div class="bars" role="img" aria-label="مبيعات آخر ٧ أيام">
            {summary.days.map((d) => (
              <div key={d.day} class="bar" title={`${iqd(d.sales)} · ${d.orders} طلب`}>
                <span class="bar-val">{d.orders || ""}</span>
                <span class="bar-fill" style={{ height: `${Math.max(3, Math.round((d.sales / top) * 100))}%` }} />
                <span class="bar-day">{weekday.format(d.day + 12 * 3_600_000)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {summary?.top.length ? (
        <div class="panel">
          <div class="panel-head">
            <h2>الأكثر طلباً هذا الأسبوع</h2>
          </div>
          <ul class="top-list">
            {summary.top.map((t) => {
              const p = products.find((x) => x.handle === t.handle)
              return (
                <li key={t.handle}>
                  <span class={`thumb tint-${Math.max(0, catalog?.categories.findIndex((c) => c.slug === p?.category) ?? 0) % 6}`}>{p ? <Img id={p.images[0]} alt="" /> : null}</span>
                  <a class="name" href={p ? `#product/${p.handle}` : "#products"}>
                    {p?.title ?? t.title}
                  </a>
                  <strong>{`${t.qty} قطعة`}</strong>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      {summary && (summary.cancelled.week || summary.cancelled.prev) ? (
        <div class="panel">
          <div class="panel-head">
            <h2>الطلبات الملغية</h2>
          </div>
          <p class="stats">
            <span>
              <strong>{summary.cancelled.week}</strong> هذا الأسبوع
            </span>
            <Trend now={summary.cancelled.week} before={summary.cancelled.prev} than="الأسبوع الماضي" lowerIsBetter />
          </p>
        </div>
      ) : null}

      <div class="panel">
        <div class="panel-head">
          <h2>أحدث الطلبات الجديدة</h2>
          <a href="#orders">الكل</a>
        </div>
        {fresh === null ? <SkeletonLines lines={3} /> : null}
        {fresh?.length === 0 ? <p class="muted small">ماكو طلبات تنتظر. ✓</p> : null}
        <ul class="mini-orders">
          {fresh?.map((o) => (
            <li key={o.id}>
              <a href="#orders">
                <span>
                  <strong>{o.name}</strong> <span class="muted small">{o.province}</span>
                </span>
                <span class="muted small">{dateAr(o.created_at)}</span>
                <strong>{iqd(o.total)}</strong>
              </a>
            </li>
          ))}
        </ul>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h2>المتجر</h2>
        </div>
        <div class="stats">
          <span>
            <strong>{products.length - drafts}</strong> منتج ظاهر
          </span>
          <span>
            <strong>{drafts}</strong> مخفي
          </span>
          <span>
            <strong>{onSale}</strong> عليه خصم
          </span>
        </div>
        <div class="quick">
          <a class="btn" href="#product/">
            + منتج جديد
          </a>
          <a class="btn ghost" href="#store/banners">
            البانرات
          </a>
          <a class="btn ghost" href="#store/delivery">
            أسعار التوصيل
          </a>
        </div>
      </div>
    </section>
  )
}
