import { useCatalog } from "../lib/catalog"
import { lookOf } from "../lib/look"
import { SkeletonLines } from "../components/ui"
import { useCallback, useEffect, useState } from "preact/hooks"
import { api, type Me, meCache } from "../lib/api"
import type { Banner, Brand, Category, Product, Settings, Look, Info } from "../lib/types"
import { SignIn } from "../pages/Account"
import { Dashboard } from "./Dashboard"
import { OrdersView } from "./Orders"
import { ProductEditor, ProductsView } from "./Products"
import { StoreView } from "./Store"
import "./admin.css"

export type AdminProduct = Product & { status: "active" | "draft"; sort: number; updated_at?: number }
export type AdminCatalog = {
  settings: Settings
  categories: Category[]
  brands: Brand[]
  banners: Banner[]
  look: Look | null
  info: Info | null
  products: AdminProduct[]
  published: string | null
  dirty: boolean
}

/** Navigation inside the panel uses the URL hash, so /admin is one static page. */
function useHash(): [string, (h: string) => void] {
  const [hash, setHash] = useState(() => location.hash.slice(1) || "home")
  useEffect(() => {
    const on = () => {
      setHash(location.hash.slice(1) || "home")
      scrollTo(0, 0)
    }
    addEventListener("hashchange", on)
    return () => removeEventListener("hashchange", on)
  }, [])
  return [hash, (h) => (location.hash = h)]
}

export default function Admin() {
  const storeName = lookOf(useCatalog()).name
  const [me, setMe] = useState<Me | null | undefined>(undefined)
  const [needsOwner, setNeedsOwner] = useState(false)
  useEffect(() => {
    api<{ user: Me | null; needsOwner: boolean }>("/api/me")
      .then((r) => {
        meCache.set(r.user)
        setMe(r.user)
        setNeedsOwner(r.needsOwner)
      })
      .catch(() => setMe(null))
  }, [])

  if (me && me.role !== "customer") return <Panel me={me} />
  return (
    <>
      <header class="admin-top">
        <a class="logo" href="/">
          {storeName}
        </a>
        <span class="muted small">الإدارة</span>
      </header>
      {me === undefined ? (
        <main class="page narrow">
          <SkeletonLines lines={4} />
        </main>
      ) : null}
      {me === null ? <SignIn title="دخول الإدارة" setupCode={needsOwner} onDone={setMe} /> : null}
      {me?.role === "customer" ? (
        <main class="page narrow center">
          <h1>هذي الصفحة للإدارة فقط</h1>
          <p class="muted">حسابك حساب زبون. المالك يقدر يضيفك من إعدادات المتجر.</p>
          <a class="btn" href="/">
            المتجر
          </a>
        </main>
      ) : null}
    </>
  )
}

/** The signed-in staff member: who they are, and the way out. Name and password are changed on /account. */
function MeView({ me }: { me: Me }) {
  const logout = async () => {
    await api("/api/auth/logout", { body: {} }).catch(() => {})
    meCache.set(null)
    location.href = "/account"
  }
  return (
    <section class="me-view">
      <div class="me-card">
        <span class="admin-me big" aria-hidden="true">
          {me.name.trim().charAt(0)}
        </span>
        <div>
          <strong>{me.name}</strong>
          <span class="muted small" dir="ltr">
            {me.phone}
          </span>
          <span class="tag">{me.role === "owner" ? "المالك: كل الصلاحيات" : "مدير: الطلبات والمنتجات والإعدادات"}</span>
        </div>
      </div>
      <div class="me-actions">
        <a class="btn ghost block" href="/account">
          الاسم وكلمة السر (صفحة حسابي)
        </a>
        <a class="btn ghost block" href="#store/staff">
          فريق الإدارة
        </a>
        <button type="button" class="btn ghost block" onClick={logout} data-testid="admin-logout">
          تسجيل الخروج
        </button>
      </div>
    </section>
  )
}

function Panel({ me }: { me: Me }) {
  const storeName = lookOf(useCatalog()).name
  const [hash, go] = useHash()
  const [catalog, setCatalog] = useState<AdminCatalog | null>(null)
  const [error, setError] = useState("")
  const [publishing, setPublishing] = useState(false)
  const reload = useCallback(() => {
    api<AdminCatalog>("/api/admin/catalog")
      .then(setCatalog)
      .catch((e) => setError(e.message))
  }, [])
  useEffect(reload, [reload])

  const publish = async () => {
    setPublishing(true)
    try {
      await api("/api/admin/publish", { body: {} })
      reload()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPublishing(false)
    }
  }

  const [raw, arg] = hash.split("/")
  const view = ["home", "orders", "products", "product", "store", "me"].includes(raw) ? raw : "home"
  const section = view === "product" ? "products" : view
  const tab = (id: string, label: string, icon: string) => (
    <a href={`#${id}`} class={section === id ? "on" : ""} aria-current={section === id ? "page" : undefined}>
      <span class="admin-ico" aria-hidden="true">
        {icon}
      </span>
      {label}
    </a>
  )

  return (
    <div class="admin">
      <header class="admin-top">
        <a class="logo" href="#home">
          {storeName}
        </a>
        <span class="muted small">الإدارة</span>
        <span class="grow" />
        {catalog?.dirty ? (
          <button class="btn small-btn" onClick={publish} disabled={publishing} data-testid="publish">
            {publishing ? "جاري النشر…" : "انشر التغييرات"}
          </button>
        ) : catalog ? (
          <span class="published">منشور ✓</span>
        ) : null}
        <a class="btn ghost small-btn plain" href="/" target="_blank" rel="noopener">
          المتجر ↗
        </a>
        <a class={view === "me" ? "admin-me on" : "admin-me"} href="#me" aria-label={`حسابي: ${me.name}`} title={me.name} data-testid="admin-me">
          {me.name.trim().charAt(0)}
        </a>
      </header>
      <nav class="admin-nav" aria-label="أقسام الإدارة">
        {tab("home", "الرئيسية", "⌂")}
        {tab("orders", "الطلبات", "▤")}
        {tab("products", "المنتجات", "◫")}
        {tab("store", "الإعدادات", "⚙")}
      </nav>
      <div class="admin-main">
        {error ? (
          <p class="error" role="alert" onClick={() => setError("")}>
            {error}
          </p>
        ) : null}
        {view === "home" ? <Dashboard me={me} catalog={catalog} onPublish={publish} publishing={publishing} /> : null}
        {view === "orders" ? <OrdersView key={arg ?? ""} initial={arg ?? "new"} /> : null}
        {catalog && view === "products" ? <ProductsView catalog={catalog} /> : null}
        {catalog && view === "product" ? (
          <ProductEditor
            catalog={catalog}
            handle={arg ? decodeURIComponent(arg) : null}
            onSaved={() => {
              reload()
              go("products")
            }}
          />
        ) : null}
        {view === "me" ? <MeView me={me} /> : null}
        {catalog && view === "store" ? <StoreView catalog={catalog} me={me} section={arg} onSaved={reload} /> : null}
        {!catalog && (view === "products" || view === "product" || view === "store") ? <SkeletonLines lines={6} /> : null}
      </div>
    </div>
  )
}
