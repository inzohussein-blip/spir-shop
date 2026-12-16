import { useEffect, useState } from "preact/hooks"
import { Img } from "../components/ui"
import { api, dateAr, STATUS } from "../lib/api"
import { iqd } from "../lib/format"

type Item = { handle: string; title: string; variant: string; qty: number; unit: number; image?: string }
export type Order = {
  id: string
  created_at: number
  status: string
  name: string
  phone: string
  province: string
  address: string
  note: string
  items: Item[]
  subtotal: number
  delivery: number
  total: number
  admin_note: string
}
type Summary = { byStatus: Record<string, number>; week: { orders: number; sales: number; today: number } }

const FLOW = ["new", "confirmed", "shipped", "delivered"]

export function OrdersView() {
  const [status, setStatus] = useState("new")
  const [q, setQ] = useState("")
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [more, setMore] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [error, setError] = useState("")

  const load = async (append = false) => {
    const before = append && orders?.length ? orders[orders.length - 1].created_at : 0
    const params = new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}), ...(before ? { before: String(before) } : {}) })
    try {
      const r = await api<{ orders: Order[]; more: boolean }>(`/api/admin/orders?${params}`)
      setOrders(append ? [...(orders ?? []), ...r.orders] : r.orders)
      setMore(r.more)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  useEffect(() => {
    setOrders(null)
    load()
  }, [status])
  useEffect(() => {
    api<Summary>("/api/admin/summary").then(setSummary).catch(() => {})
  }, [])

  const update = (o: Order) => setOrders((list) => list?.map((x) => (x.id === o.id ? o : x)) ?? null)

  return (
    <section>
      {summary ? (
        <div class="kpis">
          <div>
            <strong>{summary.week.today}</strong>
            <span>طلبات اليوم</span>
          </div>
          <div>
            <strong>{summary.week.orders}</strong>
            <span>طلبات ٧ أيام</span>
          </div>
          <div>
            <strong>{iqd(summary.week.sales)}</strong>
            <span>مبيعات ٧ أيام</span>
          </div>
        </div>
      ) : null}
      <div class="chips">
        {["new", "confirmed", "shipped", "delivered", "cancelled", ""].map((s) => (
          <button key={s} class={status === s ? "chip on" : "chip"} onClick={() => setStatus(s)}>
            {s ? STATUS[s] : "الكل"}
            {s && summary?.byStatus[s] ? ` (${summary.byStatus[s]})` : ""}
          </button>
        ))}
      </div>
      <form
        class="admin-search"
        onSubmit={(e) => {
          e.preventDefault()
          load()
        }}
      >
        <input class="input" placeholder="رقم الهاتف أو رقم الطلب" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} dir="ltr" />
        <button class="btn ghost">بحث</button>
      </form>
      {error ? <p class="error">{error}</p> : null}
      {orders === null ? <p class="muted center pad">جاري التحميل…</p> : null}
      {orders?.length === 0 ? <p class="muted center pad">ماكو طلبات هنا.</p> : null}
      <div class="orders">
        {orders?.map((o) => (
          <OrderCard key={o.id} order={o} open={open === o.id} onToggle={() => setOpen(open === o.id ? null : o.id)} onChange={update} />
        ))}
      </div>
      {more ? (
        <button class="btn ghost block" onClick={() => load(true)}>
          المزيد
        </button>
      ) : null}
    </section>
  )
}

function OrderCard({ order: o, open, onToggle, onChange }: { order: Order; open: boolean; onToggle: () => void; onChange: (o: Order) => void }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(o.admin_note)
  const [error, setError] = useState("")
  const set = async (body: { status?: string; admin_note?: string }) => {
    setBusy(true)
    setError("")
    try {
      const r = await api<{ order: Order }>(`/api/admin/orders/${o.id}`, { method: "PATCH", body })
      onChange(r.order)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const next = FLOW[FLOW.indexOf(o.status) + 1]
  const wa = `https://wa.me/964${o.phone.slice(1)}`

  return (
    <article class={`order s-${o.status}`} data-testid={`order-${o.id}`}>
      <button class="order-head" onClick={onToggle} aria-expanded={open}>
        <span>
          <strong>{o.name}</strong> <span class="muted small">{o.province}</span>
        </span>
        <span class="order-meta">
          <span class={`status s-${o.status}`}>{STATUS[o.status]}</span>
          <strong>{`${o.total.toLocaleString("en-US")}`}</strong>
        </span>
        <span class="muted small">{`${o.id} · ${dateAr(o.created_at)}`}</span>
      </button>
      {open ? (
        <div class="order-body">
          <ul class="order-items">
            {o.items.map((i) => (
              <li key={i.handle + i.variant}>
                {i.image ? <Img id={i.image} alt="" class="thumb" /> : null}
                <span>
                  {i.title}
                  {i.variant !== "قياسي" ? <span class="muted">{` · ${i.variant}`}</span> : null}
                </span>
                <span>{`${i.qty} × ${iqd(i.unit)}`}</span>
              </li>
            ))}
          </ul>
          <dl class="sum">
            <dt>المجموع</dt>
            <dd>{iqd(o.subtotal)}</dd>
            <dt>التوصيل</dt>
            <dd>{o.delivery ? iqd(o.delivery) : "مجاني"}</dd>
            <dt class="total">الإجمالي</dt>
            <dd class="total">{iqd(o.total)}</dd>
          </dl>
          <p>
            <strong>العنوان: </strong>
            {`${o.province}، ${o.address}`}
          </p>
          {o.note ? (
            <p>
              <strong>ملاحظة الزبون: </strong>
              {o.note}
            </p>
          ) : null}
          <div class="actions">
            <a class="btn ghost" href={`tel:${o.phone}`} dir="ltr">
              {o.phone}
            </a>
            <a class="btn ghost" href={wa} target="_blank" rel="noopener">
              واتساب
            </a>
          </div>
          <label class="field">
            ملاحظة داخلية
            <input class="input" value={note} onInput={(e) => setNote((e.target as HTMLInputElement).value)} onBlur={() => note !== o.admin_note && set({ admin_note: note })} />
          </label>
          {error ? <p class="error">{error}</p> : null}
          <div class="actions">
            {next ? (
              <button class="btn" disabled={busy} onClick={() => set({ status: next })} data-testid="order-next">
                {`← ${STATUS[next]}`}
              </button>
            ) : null}
            {o.status !== "cancelled" && o.status !== "delivered" ? (
              <button class="btn ghost" disabled={busy} onClick={() => confirm("إلغاء الطلب؟") && set({ status: "cancelled" })}>
                إلغاء الطلب
              </button>
            ) : null}
            {o.status === "cancelled" ? (
              <button class="btn ghost" disabled={busy} onClick={() => set({ status: "new" })}>
                إرجاعه جديد
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </article>
  )
}
