import type { ComponentChildren } from "preact"
import { useLocation } from "preact-iso"
import { media, useCatalog } from "../lib/catalog"
import { useCart } from "../lib/cart"
import { iqd } from "../lib/format"
import { percentOff, priceOf, totals } from "../lib/pricing"
import { hideToast, useToast } from "../lib/toast"
import type { Product } from "../lib/types"

/** Sized photo from the media store: the browser picks the smallest that fits. */
export function Img({ id, alt, wide, eager, class: cls }: { id: string; alt: string; wide?: boolean; eager?: boolean; class?: string }) {
  const [s, l] = wide ? [800, 1600] : [400, 800]
  return (
    <img
      class={cls}
      src={media(id, s)}
      srcset={`${media(id, s)} ${s}w, ${media(id, l)} ${l}w`}
      sizes={wide ? "100vw" : "(min-width: 900px) 220px, 50vw"}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      width={s}
      height={wide ? Math.round(s * 0.42) : Math.round(s * 1.25)}
    />
  )
}

export function Price({ product, size = "md" }: { product: Product; size?: "md" | "lg" }) {
  const { now, was } = priceOf(product)
  return (
    <div class={`price price-${size}`}>
      <span class={was ? "now sale" : "now"}>{iqd(now)}</span>
      {was ? <s class="was">{iqd(was)}</s> : null}
    </div>
  )
}

export function ProductCard({ product, eager }: { product: Product; eager?: boolean }) {
  const off = percentOff(product)
  return (
    <a class="card" href={`/p/${product.handle}`} data-testid={`product-${product.handle}`}>
      <div class="card-img">
        <Img id={product.images[0]} alt={product.title} eager={eager} />
        {off ? <span class="badge">{`-${off}%`}</span> : null}
      </div>
      <div class="card-body">
        <h3 class="card-title">{product.title}</h3>
        <Price product={product} />
      </div>
    </a>
  )
}

export function Grid({ products, empty = "لا توجد منتجات" }: { products: Product[]; empty?: string }) {
  if (!products.length) return <p class="muted center pad">{empty}</p>
  return (
    <div class="grid">
      {products.map((p, i) => (
        <ProductCard key={p.handle} product={p} eager={i < 4} />
      ))}
    </div>
  )
}

export function Section({ title, href, children }: { title: string; href?: string; children: ComponentChildren }) {
  return (
    <section class="section">
      <div class="section-head">
        <h2>{title}</h2>
        {href ? <a href={href}>عرض الكل</a> : null}
      </div>
      {children}
    </section>
  )
}

function CartIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path d="M6 7h12l-1 13H7L6 7Zm3 0a3 3 0 0 1 6 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
    </svg>
  )
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.8" fill="none" stroke="currentColor" stroke-width="1.7" />
      <path d="M4.5 20c1.2-3.6 4-5.3 7.5-5.3s6.3 1.7 7.5 5.3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
    </svg>
  )
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.7" />
      <path d="m16 16 4 4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
    </svg>
  )
}

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true">
      <path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4v-9.5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
    </svg>
  )
}

function GridIcon() {
  return (
    <svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true">
      <path d="M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
    </svg>
  )
}

/** The cart count, shared by the header and the bottom bar. */
function useCartCount() {
  return totals(useCatalog(), useCart()).count
}

/** Pages where the category strip helps; on the others the header stays one line. */
const showsCategories = (path: string) => path === "/" || /^\/(c|b)\//.test(path) || path === "/offers" || path === "/new"

export function Header() {
  const catalog = useCatalog()
  const count = useCartCount()
  const { path, query } = useLocation()
  if (path === "/admin") return null
  return (
    <header class="header">
      <div class="header-row">
        <a class="logo" href="/" aria-label="سبير، الصفحة الرئيسية">
          SPIR
        </a>
        <form class="search" action="/search" role="search">
          <SearchIcon />
          <input name="q" type="search" placeholder="ابحثي عن منتج أو ماركة" aria-label="بحث" value={path === "/search" ? (query.q ?? "") : undefined} />
        </form>
        <a class="account-link" href="/account" aria-label="حسابي" data-testid="account-link">
          <UserIcon />
        </a>
        <a class="cart-link" href="/cart" aria-label={`السلة، ${count} قطعة`} data-testid="cart-link">
          <CartIcon />
          {count ? <span class="cart-count">{count}</span> : null}
        </a>
      </div>
      {showsCategories(path) ? (
        <nav class="cats" aria-label="الأقسام">
          <a href="/offers" class={path === "/offers" ? "on" : ""}>
            العروض
          </a>
          <a href="/new" class={path === "/new" ? "on" : ""}>
            وصل حديثاً
          </a>
          {catalog.categories.map((c) => (
            <a key={c.slug} href={`/c/${c.slug}`} class={path === `/c/${c.slug}` ? "on" : ""}>
              {c.title}
            </a>
          ))}
        </nav>
      ) : null}
    </header>
  )
}

/** App-style tabs on phones. The product page and the cart show their own buy bar instead. */
export function BottomNav() {
  const count = useCartCount()
  const { path } = useLocation()
  if (path === "/admin" || path === "/cart" || path.startsWith("/p/")) return null
  const tab = (href: string, label: string, icon: preact.JSX.Element, on: boolean, badge = 0) => (
    <a href={href} class={on ? "on" : ""} aria-current={on ? "page" : undefined}>
      <span class="tab-icon">
        {icon}
        {badge ? <span class="cart-count">{badge}</span> : null}
      </span>
      {label}
    </a>
  )
  return (
    <nav class="bottom-nav" aria-label="التنقل">
      {tab("/", "الرئيسية", <HomeIcon />, path === "/")}
      {tab("/categories", "الأقسام", <GridIcon />, path === "/categories" || /^\/(c|b)\//.test(path))}
      {tab("/cart", "السلة", <CartIcon />, false, count)}
      {tab("/account", "حسابي", <UserIcon />, path === "/account")}
    </nav>
  )
}

export function ToastHost() {
  const t = useToast()
  if (!t) return null
  return (
    <div class="toast" role="status" key={t.id}>
      <span>{t.text}</span>
      {t.href ? (
        <a href={t.href} onClick={hideToast}>
          {t.action}
        </a>
      ) : null}
    </div>
  )
}

export function Footer() {
  const catalog = useCatalog()
  if (useLocation().path === "/admin") return null
  return (
    <footer class="footer">
      <div class="footer-cols">
        <div>
          <strong>SPIR</strong>
          <p class="muted">مستحضرات تجميل أصلية، توصيل لكل محافظات العراق والدفع عند الاستلام.</p>
        </div>
        <div>
          <strong>الأقسام</strong>
          {catalog.categories.map((c) => (
            <a key={c.slug} href={`/c/${c.slug}`}>
              {c.title}
            </a>
          ))}
        </div>
        <div>
          <strong>الماركات</strong>
          {catalog.brands.map((b) => (
            <a key={b.handle} href={`/b/${b.handle}`}>
              {b.title}
            </a>
          ))}
        </div>
      </div>
    </footer>
  )
}
