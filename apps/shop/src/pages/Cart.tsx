import { useEffect, useRef, useState } from "preact/hooks"
import { Img } from "../components/ui"
import { meCache } from "../lib/api"
import { useCatalog } from "../lib/catalog"
import { cart, useCart } from "../lib/cart"
import { iqd } from "../lib/format"
import { normalizePhone, PROVINCES, totals } from "../lib/pricing"

type Field = "name" | "phone" | "province" | "address" | "note"
type Form = Record<Field, string>
type Errors = Partial<Record<Field, string>>
type Placed = { id: string; total: number; count: number; signedIn: boolean }

const DRAFT = "spir.checkout"
const empty: Form = { name: "", phone: "", province: "بغداد", address: "", note: "" }

/** Checks the delivery details; returns one message per wrong field. */
function check(form: Form): { errors: Errors; phone: string | null } {
  const phone = normalizePhone(form.phone)
  const errors: Errors = {}
  if (form.name.trim().length < 2) errors.name = "اكتبي الاسم"
  if (!phone) errors.phone = "رقم الهاتف لازم يكون عراقي مثل 07701234567"
  if (form.address.trim().length < 4) errors.address = "اكتبي المنطقة وأقرب نقطة دالة"
  return { errors, phone }
}

/** Cart and checkout on one page. The only network call is placing the order. */
export function CartPage() {
  const c = useCatalog()
  const lines = useCart()
  const [ready, setReady] = useState(false)
  const [form, setForm] = useState<Form>(empty)
  const [errors, setErrors] = useState<Errors>({})
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [placed, setPlaced] = useState<Placed | null>(null)
  const [removed, setRemoved] = useState(0)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT) ?? "null")
      const me = meCache.get()
      if (saved || me) setForm({ ...empty, ...(me ? { name: me.name, phone: me.phone } : {}), ...saved, note: "" })
    } catch {
      /* no saved details */
    }
    setReady(true)
  }, [])

  const t = totals(c, lines, form.province)

  // Products taken off the store since they were added: remove them and say so.
  useEffect(() => {
    if (!t.missing.length) return
    setRemoved(t.missing.length)
    cart.drop(t.missing)
  }, [t.missing.length])

  const set = (k: Field) => (e: Event) => {
    setForm({ ...form, [k]: (e.target as HTMLInputElement).value })
    if (errors[k]) setErrors({ ...errors, [k]: undefined })
  }

  if (placed) {
    return (
      <main class="page narrow center done" data-testid="order-placed">
        <div class="done-mark" aria-hidden="true">
          ✓
        </div>
        <h1>وصل طلبك</h1>
        <dl class="sum">
          <dt>رقم الطلب</dt>
          <dd dir="ltr">{placed.id}</dd>
          <dt>عدد القطع</dt>
          <dd>{placed.count}</dd>
          <dt class="total">المبلغ عند الاستلام</dt>
          <dd class="total">{iqd(placed.total)}</dd>
        </dl>
        <p class="muted">راح نتصل بيچ لتأكيد الطلب قبل التوصيل.</p>
        <div class="stack">
          <a class="btn block" href="/">
            كمّلي التسوق
          </a>
          <a class="btn ghost block" href="/account">
            {placed.signedIn ? "تابعي طلباتك" : "سوّي حساب وتابعي طلباتك"}
          </a>
        </div>
      </main>
    )
  }

  // Until the device's cart is read, show nothing rather than "empty".
  if (!ready) return <main class="page cart" aria-busy="true" />

  const removedNote = removed ? <p class="note">{`انحذف ${removed} منتج من سلتك لأنه ما بقى متوفر.`}</p> : null

  if (!t.lines.length) {
    return (
      <main class="page narrow center">
        <h1>السلة</h1>
        {removedNote}
        <p class="muted">سلتك فارغة.</p>
        <a class="btn" href="/">
          تسوّقي الآن
        </a>
      </main>
    )
  }

  const free = c.settings.freeDeliveryOver
  const left = Math.max(free - t.subtotal, 0)

  const submit = async (e: Event) => {
    e.preventDefault()
    const { errors: found, phone } = check(form)
    setErrors(found)
    const first = (Object.keys(found) as Field[])[0]
    if (first || !phone) {
      setError(first ? found[first]! : "")
      formRef.current?.querySelector<HTMLInputElement>(`[name=${first}]`)?.focus()
      return
    }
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
      const body = (await res.json().catch(() => ({}))) as { id?: string; total?: number; error?: string }
      if (!res.ok || !body.id) {
        setError(body.error ?? "ما گدرنا نرسل الطلب، حاولي مرة ثانية")
        return
      }
      cart.clear()
      setPlaced({ id: body.id, total: body.total ?? t.total, count: t.count, signedIn: !!meCache.get() })
      window.scrollTo(0, 0)
    } catch {
      setError("ماكو اتصال بالإنترنت. سلتك محفوظة، حاولي بعد شوية.")
    } finally {
      setBusy(false)
    }
  }

  const field = (k: Field, label: string, input: preact.JSX.Element) => (
    <label class={errors[k] ? "has-error" : ""}>
      {label}
      {input}
      {errors[k] ? <span class="field-error">{errors[k]}</span> : null}
    </label>
  )

  return (
    <main class="page cart">
      <h1>{`السلة (${t.count})`}</h1>
      <div class="cart-items">
        {removedNote}
        <div class="free-bar" data-testid="free-bar">
          <span>{left ? `أضيفي ${iqd(left)} وخلي التوصيل مجاني` : "التوصيل مجاني لطلبك ✓"}</span>
          <span class="meter" aria-hidden="true">
            <span style={{ width: `${Math.min(100, Math.round((t.subtotal / free) * 100))}%` }} />
          </span>
        </div>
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
                {l.variant !== "قياسي" ? <span class="muted small">{l.variant}</span> : null}
                <div class="price">
                  <span class={l.was ? "now sale" : "now"}>{iqd(l.unit)}</span>
                  {l.was ? <s class="was">{iqd(l.was)}</s> : null}
                </div>
                <div class="qty">
                  <button type="button" aria-label={l.qty === 1 ? "حذف" : "نقّص"} onClick={() => cart.setQty(l.handle, l.variant, l.qty - 1)}>
                    {l.qty === 1 ? "×" : "−"}
                  </button>
                  <span data-testid="qty">{l.qty}</span>
                  <button type="button" aria-label="زيد" disabled={l.qty >= 20} onClick={() => cart.setQty(l.handle, l.variant, l.qty + 1)}>
                    +
                  </button>
                  <span class="line-total">{iqd(l.total)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <form class="checkout" ref={formRef} onSubmit={submit} noValidate>
        <h2>معلومات التوصيل</h2>
        {field("name", "الاسم", <input class="input" value={form.name} onInput={set("name")} autocomplete="name" name="name" required />)}
        {field(
          "phone",
          "رقم الهاتف",
          <input class="input" value={form.phone} onInput={set("phone")} inputMode="tel" autocomplete="tel" name="phone" dir="ltr" placeholder="07XX XXX XXXX" required />,
        )}
        {field(
          "province",
          "المحافظة",
          <select class="input" value={form.province} onChange={set("province")} name="province">
            {PROVINCES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>,
        )}
        {field(
          "address",
          "العنوان",
          <input class="input" value={form.address} onInput={set("address")} autocomplete="street-address" name="address" placeholder="المنطقة، أقرب نقطة دالة" required />,
        )}
        {field("note", "ملاحظة (اختياري)", <input class="input" value={form.note} onInput={set("note")} name="note" maxLength={300} />)}

        <dl class="sum">
          <dt>{`المجموع (${t.count} قطعة)`}</dt>
          <dd>{iqd(t.subtotal)}</dd>
          <dt>{`التوصيل إلى ${form.province}`}</dt>
          <dd data-testid="delivery">{t.delivery ? iqd(t.delivery) : "مجاني"}</dd>
        </dl>
        <p class="muted small">الدفع نقداً عند الاستلام، ونتصل بيچ قبل الإرسال.</p>
        {error ? (
          <p class="error" role="alert" data-testid="checkout-error">
            {error}
          </p>
        ) : null}
        <div class="place-bar">
          <div class="place-total">
            <span class="muted small">الإجمالي</span>
            <strong data-testid="total">{iqd(t.total)}</strong>
          </div>
          <button class="btn" disabled={busy} data-testid="place-order">
            {busy ? "جاري الإرسال…" : "اطلبي الآن"}
          </button>
        </div>
      </form>
    </main>
  )
}
