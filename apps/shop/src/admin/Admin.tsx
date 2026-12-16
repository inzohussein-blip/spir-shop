import { useCallback, useEffect, useState } from "preact/hooks"
import { api, type Me, meCache } from "../lib/api"
import type { Banner, Brand, Category, Product, Settings } from "../lib/types"
import { SignIn } from "../pages/Account"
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
  products: AdminProduct[]
  published: string | null
  dirty: boolean
}

/** Navigation inside the panel uses the URL hash, so /admin is one static page. */
function useHash(): [string, (h: string) => void] {
  const [hash, setHash] = useState(() => location.hash.slice(1) || "orders")
  useEffect(() => {
    const on = () => setHash(location.hash.slice(1) || "orders")
    addEventListener("hashchange", on)
    return () => removeEventListener("hashchange", on)
  }, [])
  return [hash, (h) => (location.hash = h)]
}

export default function Admin() {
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

  if (me === undefined) return <main class="page center muted">جاري التحميل…</main>
  if (!me) return <SignIn title="دخول الإدارة" setupCode={needsOwner} onDone={setMe} />
  if (me.role === "customer")
    return (
      <main class="page narrow center">
        <h1>هذي الصفحة للإدارة فقط</h1>
        <p class="muted">حسابك حساب زبون. المالك يقدر يضيفك من إعدادات المتجر.</p>
        <a class="btn" href="/">
          المتجر
        </a>
      </main>
    )
  return <Panel me={me} />
}

function Panel({ me }: { me: Me }) {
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

  const [view, arg] = hash.split("/")
  const tab = (id: string, label: string) => (
    <a href={`#${id}`} class={view === id || (id === "products" && view === "product") ? "on" : ""}>
      {label}
    </a>
  )

  return (
    <div class="admin">
      <div class="admin-bar">
        <nav class="admin-tabs">
          {tab("orders", "الطلبات")}
          {tab("products", "المنتجات")}
          {tab("store", "المتجر")}
        </nav>
        {catalog?.dirty ? (
          <button class="btn small-btn" onClick={publish} disabled={publishing} data-testid="publish">
            {publishing ? "جاري النشر…" : "انشر التغييرات"}
          </button>
        ) : catalog ? (
          <span class="muted small">منشور ✓</span>
        ) : null}
      </div>
      {error ? (
        <p class="error" onClick={() => setError("")}>
          {error}
        </p>
      ) : null}
      {view === "orders" ? <OrdersView /> : null}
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
      {catalog && view === "store" ? <StoreView catalog={catalog} me={me} onSaved={reload} /> : null}
      {!catalog && view !== "orders" ? <p class="muted center pad">جاري التحميل…</p> : null}
    </div>
  )
}
