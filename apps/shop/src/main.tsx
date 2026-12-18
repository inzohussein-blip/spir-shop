import { render } from "preact"
import { hydrate, lazy, LocationProvider, Route, Router } from "preact-iso"
import { BottomNav, Footer, Header, SheetHost, ToastHost } from "./components/ui"
import { useEffect } from "preact/hooks"
import { CatalogContext, checkForUpdate, isFirstVisit, loadCatalog, media } from "./lib/catalog"
import { PAGES } from "./lib/info"
import { lookCss, lookOf } from "./lib/look"
import { applyMode, savedMode } from "./lib/mode"
import { priceOf } from "./lib/pricing"
import type { Catalog, PageId } from "./lib/types"
import { AccountPage } from "./pages/Account"
import { CartPage } from "./pages/Cart"
import { CategoriesPage } from "./pages/Categories"
import { Home } from "./pages/Home"
import { BrandPage, CategoryPage, NewPage, OffersPage } from "./pages/Listing"
import { NotFound } from "./pages/NotFound"
import { ProductPage } from "./pages/Product"
import { SearchPage } from "./pages/Search"
import "@fontsource/ibm-plex-sans-arabic/arabic-400.css"
import "@fontsource/ibm-plex-sans-arabic/arabic-700.css"
import "./style.css"

// The store's pages (privacy, delivery, ...) carry long texts: their own small file.
const info = (name: keyof typeof import("./pages/Info")) => lazy(() => import("./pages/Info").then((m) => m[name] as () => preact.JSX.Element))
const InfoPages = PAGES.map((p) => ({ path: p.path, component: info(`${p.id[0].toUpperCase()}${p.id.slice(1)}Page` as keyof typeof import("./pages/Info")) }))

// The admin panel is its own file, downloaded only by people who open /admin.
const Admin = lazy(() => import("./admin/Admin"))

/** After moving to another page: back to the top, and the new page fades in (not on the first load). */
function moved() {
  window.scrollTo(0, 0)
  document.documentElement.classList.add("moved")
}

/** The store's colours, corners and icons, from the published catalog. */
function LookStyle({ catalog }: { catalog: Catalog }) {
  const look = lookOf(catalog)
  // visitors who never chose get the store's default (the page may have been built with an older one)
  useEffect(() => {
    if (!savedMode()) applyMode(look.mode)
  }, [look.mode])
  return <style id="look" dangerouslySetInnerHTML={{ __html: lookCss(look) }} />
}

export function App({ catalog }: { catalog: Catalog }) {
  return (
    <CatalogContext.Provider value={catalog}>
      <LookStyle catalog={catalog} />
      <LocationProvider>
        <Header />
        <Router onRouteChange={moved}>
          <Route path="/" component={Home} />
          <Route path="/categories" component={CategoriesPage} />
          <Route path="/c/:slug" component={CategoryPage} />
          <Route path="/b/:handle" component={BrandPage} />
          <Route path="/p/:handle" component={ProductPage} />
          <Route path="/offers" component={OffersPage} />
          <Route path="/new" component={NewPage} />
          <Route path="/search" component={SearchPage} />
          <Route path="/cart" component={CartPage} />
          <Route path="/account" component={AccountPage} />
          {InfoPages.map((p) => (
            <Route key={p.path} path={p.path} component={p.component} />
          ))}
          <Route path="/admin" component={Admin} />
          <Route default component={NotFound} />
        </Router>
        <Footer />
        <BottomNav />
        <ToastHost />
        <SheetHost />
      </LocationProvider>
    </CatalogContext.Provider>
  )
}

if (typeof window !== "undefined" && typeof document !== "undefined" && document.getElementById("app")) {
  // First visit on this device: ask which catalog is published (one tiny request),
  // so the page shows today's prices. Later visits check at most every 30 minutes.
  const ready = isFirstVisit() ? checkForUpdate().catch(() => null) : Promise.resolve(null)
  ready
    .then(() => loadCatalog())
    .then((catalog) => {
      const root = document.getElementById("app")!
      // The HTML was rendered from the build's catalog. With a newer published one,
      // render fresh: hydrate keeps the old prices and texts in place. The admin
      // panel depends on who is signed in, so its static HTML is only a placeholder.
      const admin = location.pathname === "/admin"
      if (catalog.version === __CATALOG_VERSION__ && !admin) hydrate(<App catalog={catalog} />, root)
      else {
        if (admin) root.textContent = ""
        render(<App catalog={catalog} />, root)
      }
    })
    .catch(() => {
      /* offline with nothing cached: the prerendered page stays readable */
    })
  if ("serviceWorker" in navigator && import.meta.env.PROD) navigator.serviceWorker.register("/sw.js")
  // A newer catalog is fetched now (the service worker keeps it) and used on the next page load.
  const check = () =>
    checkForUpdate().then((v) => {
      if (v) loadCatalog(v).catch(() => {})
    })
  setTimeout(check, 4000)
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && check())
}

/* ---------- build time: every page is rendered to static HTML ---------- */

declare const __CATALOG_VERSION__: string

declare global {
  // set by vite.config.ts while building
  var __SPIR_CATALOG__: Catalog | undefined
  var __SPIR_SITE__: string | undefined
}

type Head = { title: string; description: string; image?: string; jsonLd?: object; noindex?: boolean }

const INFO_DESC: Record<PageId, (site: string) => string> = {
  about: (s) => `تعرّفي على ${s}: متجر إلكتروني في العراق، توصيل لكل المحافظات والدفع عند الاستلام.`,
  contact: (s) => `طرق التواصل مع ${s}: واتساب، اتصال، ومواقع التواصل.`,
  shipping: (s) => `أجور ومدة التوصيل في ${s}، والدفع عند الاستلام.`,
  returns: (s) => `سياسة الاستبدال والإرجاع في ${s}.`,
  faq: (s) => `أجوبة الأسئلة الشائعة عن الطلب والتوصيل والدفع في ${s}.`,
  privacy: (s) => `سياسة الخصوصية في ${s}: شنو نجمع من معلومات وليش.`,
  terms: (s) => `الشروط والأحكام لاستعمال موقع ${s}.`,
}

function headFor(c: Catalog, path: string): Head {
  const look = lookOf(c)
  const site = look.nameAr
  const [, kind, id] = path.split("/")
  if (kind === "p") {
    const p = c.products.find((x) => x.handle === id)
    if (p) {
      const brand = c.brands.find((b) => b.handle === p.brand)
      const { now } = priceOf(p)
      return {
        title: `${p.title} | ${site}`,
        description: p.description,
        image: media(p.images[0], 800),
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "Product",
          name: p.title,
          description: p.description,
          image: p.images.map((i) => media(i, 800)),
          ...(brand ? { brand: { "@type": "Brand", name: brand.title } } : {}),
          offers: { "@type": "Offer", priceCurrency: "IQD", price: now, availability: "https://schema.org/InStock" },
        },
      }
    }
  }
  if (kind === "c") {
    const x = c.categories.find((y) => y.slug === id)
    if (x) return { title: `${x.title} | ${site}`, description: `تسوقي ${x.title} الأصلية من ${site}، توصيل لكل العراق والدفع عند الاستلام.` }
  }
  if (kind === "b") {
    const x = c.brands.find((y) => y.handle === id)
    if (x) return { title: `${x.title} | ${site}`, description: `منتجات ${x.title} الأصلية في العراق من ${site}.` }
  }
  if (path === "/offers") return { title: `العروض | ${site}`, description: `خصومات الأسبوع في ${site} على منتجات مختارة.` }
  if (path === "/categories") return { title: `الأقسام | ${site}`, description: `كل أقسام وماركات ${site}.` }
  if (path === "/new") return { title: `وصل حديثاً | ${site}`, description: `أحدث المنتجات في ${site}.` }
  if (path === "/search") return { title: `البحث | ${site}`, description: `ابحثي في منتجات ${site}.`, noindex: true }
  if (path === "/account") return { title: `حسابي | ${site}`, description: "حسابك وطلباتك.", noindex: true }
  if (path === "/admin") return { title: `الإدارة | ${site}`, description: "", noindex: true }
  const page = PAGES.find((p) => p.path === path)
  if (page) return { title: `${page.title} | ${site}`, description: INFO_DESC[page.id](site) }
  if (path === "/cart") return { title: `السلة | ${site}`, description: "سلة التسوق.", noindex: true }
  if (path === "/") return { title: look.tagline ? `${site} | ${look.tagline.split(/[،,.]/)[0]}` : site, description: look.tagline }
  return { title: `الصفحة غير موجودة | ${site}`, description: "", noindex: true }
}

export async function prerender(data: { url: string }) {
  const { default: render } = await import("preact-iso/prerender")
  const catalog = globalThis.__SPIR_CATALOG__
  if (!catalog) throw new Error("__SPIR_CATALOG__ is not set: build with vite.config.ts")
  const { html, links } = await render(<App catalog={catalog} />)
  const path = data.url.split("?")[0]
  const h = headFor(catalog, path)
  const site = globalThis.__SPIR_SITE__ ?? ""
  const abs = (u: string) => (u.startsWith("http") ? u : site + u)
  const elements = new Set<object>([
    { type: "meta", props: { name: "description", content: h.description } },
    { type: "meta", props: { property: "og:title", content: h.title } },
    { type: "meta", props: { property: "og:description", content: h.description } },
    { type: "meta", props: { property: "og:locale", content: "ar_IQ" } },
  ])
  if (site && !h.noindex) elements.add({ type: "link", props: { rel: "canonical", href: abs(path) } })
  if (h.image) elements.add({ type: "meta", props: { property: "og:image", content: abs(h.image) } })
  if (h.noindex) elements.add({ type: "meta", props: { name: "robots", content: "noindex" } })
  if (h.jsonLd) elements.add({ type: "script", props: { type: "application/ld+json" }, children: JSON.stringify(h.jsonLd).replace(/</g, "\\u003c") })
  return {
    html,
    links: new Set([...(links ?? [])].filter((l) => l.startsWith("/") && !l.includes("?"))),
    head: { lang: "ar", title: h.title, elements },
  }
}
