import { useEffect, useRef, useState } from "preact/hooks"
import type { ComponentChildren } from "preact"
import { Grid, Icon, Img, SkeletonLines } from "../components/ui"
import { api, dateAr, type Me, meCache, STATUS } from "../lib/api"
import { cart } from "../lib/cart"
import { useCatalog } from "../lib/catalog"
import { useFavs } from "../lib/favs"
import { channels, infoOf, PAGES } from "../lib/info"
import { lookOf } from "../lib/look"
import { PROVINCES } from "../lib/pricing"
import { showToast } from "../lib/toast"
import { applyMode, type Mode, savedMode } from "../lib/mode"
import { iqd } from "../lib/format"
import type { Product } from "../lib/types"

type Order = {
  id: string
  created_at: number
  status: string
  total: number
  delivery?: number
  items: { handle?: string; title: string; variant: string; qty: number; unit?: number; image?: string }[]
}

/** Where the order form keeps the last delivery details (same key as the cart page). */
const DRAFT = "spir.checkout"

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
      <SignIn onDone={setMe} welcome>
        <Favorites />
        <section class="acc-group">
          <h2 class="acc-title">المظهر</h2>
          <Appearance bare />
        </section>
        <Help />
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
function Appearance({ bare }: { bare?: boolean }) {
  const store = lookOf(useCatalog()).mode
  const [mode, setMode] = useState<Mode>(store)
  useEffect(() => setMode(savedMode() ?? store), [store])
  const pick = (m: Mode) => {
    setMode(m)
    applyMode(m, true)
  }
  return (
    <section class="appearance">
      {bare ? null : <h2 class="h3">المظهر</h2>}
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
    <section id="favs" class="acc-group favs" ref={box}>
      <h2 class="acc-title">{`المفضلة${list.length ? ` (${list.length})` : ""}`}</h2>
      {list.length ? (
        <Grid products={list} />
      ) : (
        <div class="empty-box">
          <Icon name="heart" size={34} />
          <p>اضغطي ♡ على أي منتج حتى تلگينه هنا.</p>
        </div>
      )}
    </section>
  )
}

export function SignIn({ onDone, title = "حسابي", setupCode = false, welcome = false, children }: { onDone: (m: Me) => void; title?: string; setupCode?: boolean; welcome?: boolean; children?: ComponentChildren }) {
  const store = lookOf(useCatalog()).nameAr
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
    <main class="page narrow account">
      {welcome ? (
        <section class="welcome">
          <span class="avatar" aria-hidden="true">
            <Icon name="heart" size={26} />
          </span>
          <h1>{`أهلاً بيچ في ${store}`}</h1>
          <p class="muted">سجّلي دخول حتى تتابعين طلباتك، ويتعبّى اسمچ ورقمچ تلقائياً بكل طلب.</p>
        </section>
      ) : (
        <h1>{title}</h1>
      )}
      {!setupCode ? (
        <div class="seg" role="tablist">
          <button role="tab" aria-selected={mode === "login"} class={mode === "login" ? "chip on" : "chip"} onClick={() => setMode("login")}>
            تسجيل الدخول
          </button>
          <button role="tab" aria-selected={mode === "register"} class={mode === "register" ? "chip on" : "chip"} onClick={() => setMode("register")}>
            حساب جديد
          </button>
        </div>
      ) : (
        <p class="muted">أول مرة: أنشئ حساب المالك بالرمز اللي وصلك.</p>
      )}
      <form class="checkout auth-form" onSubmit={submit} noValidate>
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
        {mode === "register" && !setupCode ? (
          <p class="muted small">
            بإنشاء الحساب توافقين على <a href="/terms">الشروط</a> و<a href="/privacy">سياسة الخصوصية</a>.
          </p>
        ) : null}
      </form>
      {children}
    </main>
  )
}

const STEPS = ["new", "confirmed", "shipped", "delivered"] as const
const OPEN = new Set(["new", "confirmed", "shipped"])

/** A row that opens in place: icon, title, a short hint, and its content underneath. */
function Row({ icon, title, hint, id, children, danger }: { icon: string; title: string; hint?: string; id?: string; children: ComponentChildren; danger?: boolean }) {
  return (
    <details class={danger ? "acc-row danger" : "acc-row"} id={id}>
      <summary>
        <span class="acc-ico">
          <Icon name={icon} />
        </span>
        <span class="acc-row-text">
          <strong>{title}</strong>
          {hint ? <span class="muted small">{hint}</span> : null}
        </span>
        <span class="acc-chev">
          <Icon name="chev" size={18} />
        </span>
      </summary>
      <div class="acc-row-body">{children}</div>
    </details>
  )
}

function LinkRow({ icon, title, hint, href, external }: { icon: string; title: string; hint?: string; href: string; external?: boolean }) {
  return (
    <a class="acc-row link-row" href={href} target={external ? "_blank" : undefined} rel={external ? "noopener" : undefined}>
      <span class="acc-ico">
        <Icon name={icon} />
      </span>
      <span class="acc-row-text">
        <strong>{title}</strong>
        {hint ? <span class="muted small">{hint}</span> : null}
      </span>
      <span class="acc-chev">
        <Icon name="chev" size={18} />
      </span>
    </a>
  )
}

/** Help pages and the store's contact links: shown signed in or not. */
function Help() {
  const c = useCatalog()
  const ch = channels(infoOf(c))
  const wa = ch.find((x) => x.id === "whatsapp")
  return (
    <section class="acc-group">
      <h2 class="acc-title">المساعدة</h2>
      <div class="acc-list">
        {wa ? <LinkRow icon="whatsapp" title="كلّمينا على واتساب" hint={wa.value} href={wa.href} external /> : null}
        {PAGES.map((p) => (
          <LinkRow key={p.id} icon={HELP_ICON[p.id]} title={p.title} href={p.path} />
        ))}
      </div>
    </section>
  )
}

const HELP_ICON: Record<string, string> = { shipping: "truck", returns: "repeat", faq: "help", contact: "phone", about: "store", privacy: "shield", terms: "check" }

/** Name, phone, province and address used to fill the order form: kept on this device. */
function DeliveryDetails({ me }: { me: Me }) {
  const [v, setV] = useState({ name: me.name, phone: me.phone, province: "بغداد", address: "" })
  const [msg, setMsg] = useState("")
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT) ?? "null")
      if (saved) setV((x) => ({ ...x, ...saved }))
    } catch {
      /* nothing saved */
    }
  }, [])
  const save = (e: Event) => {
    e.preventDefault()
    try {
      localStorage.setItem(DRAFT, JSON.stringify(v))
      setMsg("انحفظ على هذا الجهاز ✓")
    } catch {
      setMsg("ما گدرنا نحفظ على هذا الجهاز")
    }
  }
  const set = (k: keyof typeof v) => (e: Event) => setV({ ...v, [k]: (e.target as HTMLInputElement).value })
  return (
    <form class="checkout tight" onSubmit={save}>
      <p class="muted small">تتعبّى تلقائياً بالسلة. تنحفظ على هذا الجهاز بس.</p>
      <label>
        الاسم
        <input class="input" value={v.name} onInput={set("name")} autocomplete="name" />
      </label>
      <label>
        رقم الهاتف
        <input class="input" value={v.phone} onInput={set("phone")} inputMode="tel" dir="ltr" autocomplete="tel" />
      </label>
      <label>
        المحافظة
        <select class="input" value={v.province} onChange={set("province")}>
          {PROVINCES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label>
        العنوان
        <input class="input" value={v.address} onInput={set("address")} placeholder="المنطقة، أقرب نقطة دالة" autocomplete="street-address" data-testid="saved-address" />
      </label>
      {msg ? <p class="muted small">{msg}</p> : null}
      <button class="btn ghost block">حفظ</button>
    </form>
  )
}

function OrderCard({ o }: { o: Order }) {
  const c = useCatalog()
  const wa = channels(infoOf(c), `مرحبا، عندي سؤال عن طلبي ${o.id}`).find((x) => x.id === "whatsapp")
  const step = STEPS.indexOf(o.status as (typeof STEPS)[number])
  const count = o.items.reduce((n, i) => n + i.qty, 0)
  const again = () => {
    let n = 0
    for (const i of o.items) {
      const p = i.handle ? c.products.find((x) => x.handle === i.handle) : undefined
      if (p && p.variants.some((v) => v.title === i.variant)) {
        cart.add(p.handle, i.variant, i.qty)
        n++
      }
    }
    showToast(n ? (n < o.items.length ? "انضافت المنتجات المتوفرة للسلة" : "انضاف الطلب للسلة") : "هاي المنتجات ما بقت متوفرة", n ? { href: "/cart", label: "السلة" } : undefined)
  }
  return (
    <li class="order-card" data-testid={`my-order-${o.id}`}>
      <div class="order-head">
        <span>
          <strong dir="ltr">{o.id}</strong>
          <span class="muted small">{dateAr(o.created_at)}</span>
        </span>
        <span class={`status s-${o.status}`}>{STATUS[o.status] ?? o.status}</span>
      </div>
      {o.status !== "cancelled" && step >= 0 ? (
        <ol class="steps" aria-label="حالة الطلب">
          {STEPS.map((s, i) => (
            <li key={s} class={i <= step ? "reached" : ""} aria-current={i === step ? "step" : undefined}>
              <span />
              {STATUS[s]}
            </li>
          ))}
        </ol>
      ) : null}
      <div class="order-thumbs">
        {o.items.slice(0, 4).map((i, k) =>
          i.image ? (
            <span key={k} class="line-img">
              <Img id={i.image} alt={i.title} />
            </span>
          ) : null,
        )}
        {o.items.length > 4 ? <span class="more">{`+${o.items.length - 4}`}</span> : null}
      </div>
      <details class="fold order-more">
        <summary>
          <span>{`${count} قطعة`}</span>
          <strong>{iqd(o.total)}</strong>
        </summary>
        <ul class="order-items">
          {o.items.map((i, k) => (
            <li key={k}>
              <span>{`${i.title}${i.variant && i.variant !== "قياسي" ? ` (${i.variant})` : ""} × ${i.qty}`}</span>
              {i.unit ? <span>{iqd(i.unit * i.qty)}</span> : null}
            </li>
          ))}
          {o.delivery !== undefined ? (
            <li class="muted">
              <span>التوصيل</span>
              <span>{o.delivery ? iqd(o.delivery) : "مجاني"}</span>
            </li>
          ) : null}
          <li>
            <strong>المجموع عند الاستلام</strong>
            <strong>{iqd(o.total)}</strong>
          </li>
        </ul>
      </details>
      <div class="order-actions">
        <button type="button" class="btn ghost" onClick={again} data-testid="reorder">
          <Icon name="repeat" size={18} /> اطلبي مرة ثانية
        </button>
        {wa && OPEN.has(o.status) ? (
          <a class="btn ghost" href={wa.href} target="_blank" rel="noopener">
            <Icon name="whatsapp" size={18} /> استفسري
          </a>
        ) : null}
      </div>
    </li>
  )
}

function Orders({ orders }: { orders: Order[] | null }) {
  const [tab, setTab] = useState<"all" | "open" | "done">("all")
  const list = (orders ?? []).filter((o) => (tab === "all" ? true : tab === "open" ? OPEN.has(o.status) : !OPEN.has(o.status)))
  return (
    <section class="acc-group" id="orders">
      <h2 class="acc-title">طلباتي</h2>
      {orders?.length ? (
        <div class="chips" role="tablist">
          {(
            [
              ["all", "الكل"],
              ["open", "الجارية"],
              ["done", "المنتهية"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} class={tab === id ? "chip on" : "chip"} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {orders === null ? <SkeletonLines lines={3} /> : null}
      {orders?.length === 0 ? (
        <div class="empty-box">
          <Icon name="box" size={34} />
          <p>ما عندچ طلبات بعد.</p>
          <a class="btn" href="/">
            تسوّقي الآن
          </a>
        </div>
      ) : null}
      {orders?.length && !list.length ? <p class="muted">ماكو طلبات بهذا القسم.</p> : null}
      <ul class="orders-list">
        {list.map((o) => (
          <OrderCard key={o.id} o={o} />
        ))}
      </ul>
    </section>
  )
}

/** Quick ways into the admin panel, for staff. */
function StaffCard({ me }: { me: Me }) {
  const links: [string, string, string][] = [
    ["#orders", "الطلبات", "box"],
    ["#products", "المنتجات", "store"],
    ["#home", "الإحصائيات", "chart"],
    ["#store/look", "شكل المتجر", "edit"],
    ["#store/pages", "الصفحات والسياسات", "shield"],
    ["#store", "الإعدادات", "gear"],
  ]
  return (
    <section class="staff-card" data-testid="staff-card">
      <div class="staff-head">
        <span>
          <strong>لوحة الإدارة</strong>
          <span class="muted small">{me.role === "owner" ? "انت مالك المتجر" : "انت ضمن فريق الإدارة"}</span>
        </span>
        <a class="btn small-btn" href="/admin">
          افتح اللوحة
        </a>
      </div>
      <div class="staff-links">
        {links.map(([h, label, icon]) => (
          <a key={h} href={`/admin${h}`}>
            <Icon name={icon} />
            {label}
          </a>
        ))}
      </div>
    </section>
  )
}

function NameEdit({ me, onChange }: { me: Me; onChange: (m: Me) => void }) {
  const [name, setName] = useState(me.name)
  const [msg, setMsg] = useState("")
  const save = async (e: Event) => {
    e.preventDefault()
    try {
      const r = await api<{ user: Me }>("/api/me/profile", { method: "PUT", body: { name } })
      meCache.set(r.user)
      onChange(r.user)
      setMsg("انحفظ ✓")
    } catch (err) {
      setMsg((err as Error).message)
    }
  }
  return (
    <form class="checkout tight" onSubmit={save}>
      <label>
        الاسم
        <input class="input" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} autocomplete="name" data-testid="profile-name" />
      </label>
      <p class="muted small">رقم الهاتف هو اسم الدخول، وما يتغيّر.</p>
      {msg ? <p class="muted small">{msg}</p> : null}
      <button class="btn ghost block" data-testid="save-name">
        حفظ
      </button>
    </form>
  )
}

function DeleteAccount({ onOut }: { onOut: () => void }) {
  const [password, setPassword] = useState("")
  const [msg, setMsg] = useState("")
  const del = async (e: Event) => {
    e.preventDefault()
    if (!confirm("متأكدة؟ الحساب ينحذف نهائياً.")) return
    try {
      await api("/api/me/delete", { body: { password } })
      meCache.set(null)
      onOut()
    } catch (err) {
      setMsg((err as Error).message)
    }
  }
  return (
    <form class="checkout tight" onSubmit={del}>
      <p class="muted small">ينحذف اسمك ورقمك وكلمة السر. الطلبات السابقة تبقى عند المتجر بدون ربط بحسابك. المفضلة والسلة تبقى على جهازك.</p>
      <label>
        كلمة السر للتأكيد
        <input class="input" type="password" value={password} onInput={(e) => setPassword((e.target as HTMLInputElement).value)} autocomplete="current-password" />
      </label>
      {msg ? (
        <p class="error" role="alert">
          {msg}
        </p>
      ) : null}
      <button class="btn danger block" data-testid="delete-account">
        احذف حسابي
      </button>
    </form>
  )
}

const monthAr = (ms: number) => new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { month: "long", year: "numeric", timeZone: "Asia/Baghdad" }).format(ms)

function Profile({ me: first, onOut }: { me: Me; onOut: () => void }) {
  const [me, setMe] = useState(first)
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [pw, setPw] = useState({ current: "", next: "" })
  const [msg, setMsg] = useState("")
  const favs = useFavs()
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
      setMsg("تغيّرت كلمة السر ✓ وانطلعتي من باقي الأجهزة.")
    } catch (err) {
      setMsg((err as Error).message)
    }
  }
  const open = orders?.filter((o) => OPEN.has(o.status)).length ?? 0
  const staff = me.role !== "customer"

  return (
    <main class="page narrow account" data-testid="account">
      <section class="profile-card">
        <span class="avatar" aria-hidden="true">
          {me.name.trim().charAt(0)}
        </span>
        <span class="profile-text">
          <h1>{`أهلاً ${me.name}`}</h1>
          <span class="muted small" dir="ltr">
            {me.phone}
          </span>
          <span class="muted small">
            {me.since ? `معنا من ${monthAr(me.since)}` : ""}
            {staff ? <span class="role-tag">{me.role === "owner" ? "المالك" : "الإدارة"}</span> : null}
          </span>
        </span>
      </section>

      <div class="stats">
        <a href="#orders">
          <strong>{orders?.length ?? "…"}</strong>
          <span>طلباتي</span>
        </a>
        <a href="#orders">
          <strong>{orders ? open : "…"}</strong>
          <span>جارية</span>
        </a>
        <a href="#favs">
          <strong>{favs.length}</strong>
          <span>المفضلة</span>
        </a>
      </div>

      {staff ? <StaffCard me={me} /> : null}

      <Orders orders={orders} />
      <Favorites />

      <section class="acc-group">
        <h2 class="acc-title">الإعدادات</h2>
        <div class="acc-list">
          <Row icon="edit" title="الاسم" hint={me.name}>
            <NameEdit me={me} onChange={setMe} />
          </Row>
          <Row icon="pin" title="بيانات التوصيل" hint="العنوان اللي يتعبّى بالسلة">
            <DeliveryDetails me={me} />
          </Row>
          <Row icon="moon" title="المظهر" hint="نهاري، ليلي، أو حسب الهاتف">
            <Appearance bare />
          </Row>
          <Row icon="lock" title="كلمة السر" hint="تغييرها يطلّعك من باقي الأجهزة">
            <form class="checkout tight" onSubmit={changePw}>
              <input class="input" type="password" placeholder="الحالية" value={pw.current} onInput={(e) => setPw({ ...pw, current: (e.target as HTMLInputElement).value })} autocomplete="current-password" />
              <input class="input" type="password" placeholder="الجديدة (8 أحرف أو أكثر)" value={pw.next} onInput={(e) => setPw({ ...pw, next: (e.target as HTMLInputElement).value })} autocomplete="new-password" />
              {msg ? <p class="muted small">{msg}</p> : null}
              <button class="btn ghost block">حفظ</button>
            </form>
          </Row>
          {!staff ? (
            <Row icon="trash" title="حذف الحساب" hint="نهائي" danger>
              <DeleteAccount onOut={onOut} />
            </Row>
          ) : null}
        </div>
      </section>

      <Help />

      <button class="btn ghost block logout" onClick={logout} data-testid="logout">
        <Icon name="logout" size={18} /> تسجيل الخروج
      </button>
    </main>
  )
}
