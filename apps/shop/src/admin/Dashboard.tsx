import { useEffect, useState } from "preact/hooks"
import { api, dateAr, type Me } from "../lib/api"
import { iqd } from "../lib/format"
import { discountOf } from "../lib/pricing"
import type { AdminCatalog } from "./Admin"
import type { Order } from "./Orders"

export type Summary = {
  byStatus: Record<string, number>
  week: { orders: number; sales: number; today: number }
  days: { day: number; orders: number; sales: number }[]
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
          <strong>{summary ? waiting : "…"}</strong>
          <span>طلبات تنتظر التأكيد</span>
        </a>
        <a href="#orders/confirmed">
          <strong>{summary ? toShip : "…"}</strong>
          <span>جاهزة للإرسال</span>
        </a>
        <div>
          <strong>{summary ? summary.week.today : "…"}</strong>
          <span>طلبات اليوم</span>
        </div>
        <div>
          <strong>{summary ? iqd(summary.week.sales) : "…"}</strong>
          <span>{`مبيعات ٧ أيام (${summary?.week.orders ?? 0} طلب)`}</span>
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

      <div class="panel">
        <div class="panel-head">
          <h2>أحدث الطلبات الجديدة</h2>
          <a href="#orders">الكل</a>
        </div>
        {fresh === null ? <p class="muted small">جاري التحميل…</p> : null}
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
