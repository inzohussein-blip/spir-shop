import { useEffect, useRef, useState } from "preact/hooks"
import type { ComponentChildren } from "preact"
import { Grid, Img, SkeletonLines } from "../components/ui"
import { api, dateAr, type Me, meCache, STATUS } from "../lib/api"
import { useCatalog } from "../lib/catalog"
import { useFavs } from "../lib/favs"
import { lookOf } from "../lib/look"
import { applyMode, type Mode, savedMode } from "../lib/mode"
import { iqd } from "../lib/format"
import type { Product } from "../lib/types"

type Order = { id: string; created_at: number; status: string; total: number; items: { title: string; variant: string; qty: number; image?: string }[] }

/** Sign in / sign up, then "my orders". Rendered on the device only (never prerendered with data). */
export function AccountPage() {
  const [me, setMe] = useState<Me | null | undefined>(undefined)
  useEffect(() => {
    api<{ user: Me | null }>("/api/me")
      .then((r) => {
        meCache.set(r.user)
        setMe(r.user)
      })
      .catch(() => setMe(meCache.get()))
  }, [])

  if (me === undefined)
    return (
      <main class="page narrow">
        <div class="skel skel-title" />
        <SkeletonLines lines={4} />
      </main>
    )
  if (!me)
    return (
      <SignIn onDone={setMe}>
        <Favorites />
        <Appearance />
      </SignIn>
    )
  return <Profile me={me} onOut={() => setMe(null)} />
}

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "light", label: "نهاري", hint: "ألوان فاتحة" },
  { id: "dark", label: "ليلي", hint: "ألوان داكنة مريحة بالليل" },
  { id: "auto", label: "حسب الهاتف", hint: "يتبع إعداد هاتفك" },
]

/** Light, dark, or the phone's setting: kept on this device, no account needed. */
function Appearance() {
  const store = lookOf(useCatalog()).mode
  const [mode, setMode] = useState<Mode>(store)
  useEffect(() => setMode(savedMode() ?? store), [store])
  const pick = (m: Mode) => {
    setMode(m)
    applyMode(m, true)
  }
  return (
    <section class="appearance">
      <h2 class="h3">المظهر</h2>
      <div class="mode-pick" role="radiogroup" aria-label="المظهر">
        {MODES.map((m) => (
          <button key={m.id} role="radio" aria-checked={mode === m.id} class={mode === m.id ? "mode on" : "mode"} onClick={() => pick(m.id)} data-testid={`mode-${m.id}`}>
            <span class={`mode-swatch m-${m.id}`} aria-hidden="true" />
            <strong>{m.label}</strong>
            <span class="muted small">{m.hint}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

/** Hearted products: kept on this device, so they show before signing in too. */
function Favorites() {
  const c = useCatalog()
  const favs = useFavs()
  const list = favs.map((h) => c.products.find((p) => p.handle === h)).filter((p): p is Product => !!p)
  const box = useRef<HTMLElement>(null)
  useEffect(() => {
    if (location.hash === "#favs" && list.length) box.current?.scrollIntoView({ block: "start" })
  }, [list.length])
  return (
    <section id="favs" class="favs" ref={box}>
      <h2 class="h3">{`المفضلة${list.length ? ` (${list.length})` : ""}`}</h2>
      {list.length ? <Grid products={list} /> : <p class="muted small">اضغطي ♡ على أي منتج حتى تلقينه هنا.</p>}
    </section>
  )
}

export function SignIn({ onDone, title = "حسابي", setupCode = false, children }: { onDone: (m: Me) => void; title?: string; setupCode?: boolean; children?: ComponentChildren }) {
  const [mode, setMode] = useState<"login" | "register">(setupCode ? "register" : "login")
  const [form, setForm] = useState({ name: "", phone: "", password: "", code: "" })
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof form) => (e: Event) => setForm({ ...form, [k]: (e.target as HTMLInputElement).value })

  const submit = async (e: Event) => {
    e.preventDefault()
    setBusy(true)
    setError("")
    try {
      const body = mode === "login" ? { phone: form.phone, password: form.password } : { name: form.name, phone: form.phone, password: form.password, ...(setupCode ? { code: form.code } : {}) }
      const r = await api<{ user: Me }>(`/api/auth/${mode}`, { body })
      meCache.set(r.user)
      onDone(r.user)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main class="page narrow">
      <h1>{title}</h1>
      {!setupCode ? (
        <div class="chips">
          <button class={mode === "login" ? "chip on" : "chip"} onClick={() => setMode("login")}>
            تسجيل الدخول
          </button>
          <button class={mode === "register" ? "chip on" : "chip"} onClick={() => setMode("register")}>
            حساب جديد
          </button>
        </div>
      ) : (
        <p class="muted">أول مرة: أنشئ حساب المالك بالرمز اللي وصلك.</p>
      )}
      <form class="checkout" onSubmit={submit} noValidate>
        {setupCode ? (
          <label>
            رمز الإعداد
            <input class="input" value={form.code} onInput={set("code")} dir="ltr" autocomplete="off" name="code" />
          </label>
        ) : null}
        {mode === "register" ? (
          <label>
            الاسم
            <input class="input" value={form.name} onInput={set("name")} autocomplete="name" name="name" />
          </label>
        ) : null}
        <label>
          رقم الهاتف
          <input class="input" value={form.phone} onInput={set("phone")} inputMode="tel" autocomplete="tel" dir="ltr" placeholder="07XX XXX XXXX" name="phone" />
        </label>
        <label>
          كلمة السر
          <input class="input" type="password" value={form.password} onInput={set("password")} autocomplete={mode === "login" ? "current-password" : "new-password"} name="password" />
        </label>
        {error ? (
          <p class="error" role="alert">
            {error}
          </p>
        ) : null}
        <button class="btn block" disabled={busy} data-testid="auth-submit">
          {busy ? "لحظة…" : mode === "login" ? "دخول" : "إنشاء الحساب"}
        </button>
      </form>
      {children}
    </main>
  )
}

function Profile({ me, onOut }: { me: Me; onOut: () => void }) {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [pw, setPw] = useState({ current: "", next: "" })
  const [msg, setMsg] = useState("")
  useEffect(() => {
    api<{ orders: Order[] }>("/api/me/orders")
      .then((r) => setOrders(r.orders))
      .catch(() => setOrders([]))
  }, [])

  const logout = async () => {
    await api("/api/auth/logout", { body: {} }).catch(() => {})
    meCache.set(null)
    onOut()
  }
  const changePw = async (e: Event) => {
    e.preventDefault()
    try {
      await api("/api/me/password", { method: "PUT", body: pw })
      setPw({ current: "", next: "" })
      setMsg("تغيّرت كلمة السر ✓")
    } catch (err) {
      setMsg((err as Error).message)
    }
  }

  return (
    <main class="page narrow" data-testid="account">
      <h1>{`أهلاً ${me.name}`}</h1>
      <p class="muted" dir="ltr" style={{ textAlign: "right" }}>
        {me.phone}
      </p>
      {me.role !== "customer" ? (
        <a class="btn ghost block" href="/admin">
          لوحة الإدارة
        </a>
      ) : null}

      <h2 class="h3">طلباتي</h2>
      {orders === null ? <SkeletonLines lines={3} /> : null}
      {orders?.length === 0 ? <p class="muted">ما عندك طلبات بعد.</p> : null}
      <ul class="lines">
        {orders?.map((o) => (
          <li key={o.id} class="line">
            {o.items[0]?.image ? (
              <span class="line-img">
                <Img id={o.items[0].image} alt="" />
              </span>
            ) : null}
            <div class="line-body">
              <strong>{o.id}</strong>
              <span class="muted small">{dateAr(o.created_at)}</span>
              <span>{o.items.map((i) => `${i.title} × ${i.qty}`).join("، ")}</span>
              <span>
                <span class={`status s-${o.status}`}>{STATUS[o.status] ?? o.status}</span> {iqd(o.total)}
              </span>
            </div>
          </li>
        ))}
      </ul>

      <Favorites />
      <Appearance />

      <h2 class="h3">تغيير كلمة السر</h2>
      <form class="checkout" onSubmit={changePw}>
        <input class="input" type="password" placeholder="الحالية" value={pw.current} onInput={(e) => setPw({ ...pw, current: (e.target as HTMLInputElement).value })} autocomplete="current-password" />
        <input class="input" type="password" placeholder="الجديدة (8 أحرف أو أكثر)" value={pw.next} onInput={(e) => setPw({ ...pw, next: (e.target as HTMLInputElement).value })} autocomplete="new-password" />
        {msg ? <p class="muted">{msg}</p> : null}
        <button class="btn ghost block">حفظ</button>
      </form>
      <button class="btn ghost block" style={{ marginTop: "16px" }} onClick={logout} data-testid="logout">
        تسجيل الخروج
      </button>
    </main>
  )
}
