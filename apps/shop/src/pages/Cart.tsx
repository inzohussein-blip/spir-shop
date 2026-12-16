import { useEffect, useState } from "preact/hooks"
import { Img } from "../components/ui"
import { meCache } from "../lib/api"
import { useCatalog } from "../lib/catalog"
import { cart, useCart } from "../lib/cart"
import { iqd } from "../lib/format"
import { normalizePhone, PROVINCES, totals } from "../lib/pricing"

type Form = { name: string; phone: string; province: string; address: string; note: string }
type Placed = { id: string; total: number }

const DRAFT = "spir.checkout"
const empty: Form = { name: "", phone: "", province: "بغداد", address: "", note: "" }

/** Cart and checkout on one page. The only network call is placing the order. */
export function CartPage() {
  const c = useCatalog()
  const lines = useCart()
  const [form, setForm] = useState<Form>(empty)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [placed, setPlaced] = useState<Placed | null>(null)

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT) ?? "null")
      const me = meCache.get()
      if (saved || me) setForm({ ...empty, ...(me ? { name: me.name, phone: me.phone } : {}), ...saved, note: "" })
    } catch {
      /* no saved details */
    }
  }, [])

  const t = totals(c, lines, form.province)
  const set = (k: keyof Form) => (e: Event) => setForm({ ...form, [k]: (e.target as HTMLInputElement).value })

  if (placed) {
    return (
      <main class="page narrow center" data-testid="order-placed">
        <h1>وصل طلبك ✓</h1>
        <p>{`رقم الطلب: ${placed.id}`}</p>
        <p>{`المبلغ عند الاستلام: ${iqd(placed.total)}`}</p>
        <p class="muted">راح نتصل بيچ لتأكيد الطلب قبل التوصيل.</p>
        <a class="btn" href="/">
          كمّلي التسوق
        </a>
      </main>
    )
  }

  if (!t.lines.length) {
    return (
      <main class="page narrow center">
        <h1>السلة</h1>
        <p class="muted">سلتك فارغة.</p>
        <a class="btn" href="/">
          تسوّقي الآن
        </a>
      </main>
    )
  }

  const submit = async (e: Event) => {
    e.preventDefault()
    const phone = normalizePhone(form.phone)
    if (form.name.trim().length < 2) return setError("اكتبي الاسم")
    if (!phone) return setError("رقم الهاتف لازم يكون عراقي مثل 07701234567")
    if (form.address.trim().length < 4) return setError("اكتبي العنوان بالتفصيل")
    setError("")
    setBusy(true)
    try {
      localStorage.setItem(DRAFT, JSON.stringify({ name: form.name, phone, province: form.province, address: form.address }))
    } catch {
      /* not saved for next time */
    }
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...form, phone, lines: t.lines.map(({ handle, variant, qty }) => ({ handle, variant, qty })) }),
      })
      const body = (await res.json().catch(() => ({}))) as Partial<Placed> & { error?: string }
      if (!res.ok || !body.id) {
        setError(body.error ?? "ما گدرنا نرسل الطلب، حاولي مرة ثانية")
        return
      }
      cart.clear()
      setPlaced({ id: body.id, total: body.total ?? t.total })
    } catch {
      setError("ماكو اتصال بالإنترنت. سلتك محفوظة، حاولي بعد شوية.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <main class="page cart">
      <h1>{`السلة (${t.count})`}</h1>
      <ul class="lines">
        {t.lines.map((l) => (
          <li key={`${l.handle}|${l.variant}`} class="line" data-testid={`line-${l.handle}`}>
            <a href={`/p/${l.handle}`} class="line-img">
              <Img id={l.product.images[0]} alt={l.product.title} />
            </a>
            <div class="line-body">
              <a href={`/p/${l.handle}`} class="line-title">
                {l.product.title}
              </a>
              {l.variant !== "قياسي" ? <span class="muted">{l.variant}</span> : null}
              <div class="price">
                <span class={l.was ? "now sale" : "now"}>{iqd(l.unit)}</span>
                {l.was ? <s class="was">{iqd(l.was)}</s> : null}
              </div>
              <div class="qty">
                <button aria-label="نقّص" onClick={() => cart.setQty(l.handle, l.variant, l.qty - 1)}>
                  −
                </button>
                <span data-testid="qty">{l.qty}</span>
                <button aria-label="زيد" onClick={() => cart.setQty(l.handle, l.variant, l.qty + 1)}>
                  +
                </button>
                <button class="link" onClick={() => cart.setQty(l.handle, l.variant, 0)}>
                  حذف
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <form class="checkout" onSubmit={submit} noValidate>
        <h2>معلومات التوصيل</h2>
        <label>
          الاسم
          <input class="input" value={form.name} onInput={set("name")} autocomplete="name" name="name" required />
        </label>
        <label>
          رقم الهاتف
          <input class="input" value={form.phone} onInput={set("phone")} inputMode="tel" autocomplete="tel" name="phone" dir="ltr" placeholder="07XX XXX XXXX" required />
        </label>
        <label>
          المحافظة
          <select class="input" value={form.province} onChange={set("province")} name="province">
            {PROVINCES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label>
          العنوان
          <input class="input" value={form.address} onInput={set("address")} autocomplete="street-address" name="address" placeholder="المنطقة، أقرب نقطة دالة" required />
        </label>
        <label>
          ملاحظة (اختياري)
          <input class="input" value={form.note} onInput={set("note")} name="note" maxLength={300} />
        </label>

        <dl class="sum">
          <dt>المجموع</dt>
          <dd>{iqd(t.subtotal)}</dd>
          <dt>التوصيل</dt>
          <dd data-testid="delivery">{t.delivery ? iqd(t.delivery) : "مجاني"}</dd>
          <dt class="total">الإجمالي</dt>
          <dd class="total" data-testid="total">
            {iqd(t.total)}
          </dd>
        </dl>
        {t.delivery ? <p class="muted small">{`أضيفي ${iqd(c.settings.freeDeliveryOver - t.subtotal)} وخلي التوصيل مجاني`}</p> : null}
        {error ? (
          <p class="error" role="alert" data-testid="checkout-error">
            {error}
          </p>
        ) : null}
        <button class="btn block" disabled={busy} data-testid="place-order">
          {busy ? "جاري الإرسال…" : "اطلبي الآن، الدفع عند الاستلام"}
        </button>
      </form>
    </main>
  )
}
