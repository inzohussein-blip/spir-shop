import type { ComponentChildren, RefObject } from "preact"
import { useEffect, useRef, useState } from "preact/hooks"
import { useLocation } from "preact-iso"
import { media, productByHandle, useCatalog } from "../lib/catalog"
import { cart, onCartAdd, useCart } from "../lib/cart"
import { toggleFav, useFavs } from "../lib/favs"
import { iqd } from "../lib/format"
import { percentOff, priceOf, totals } from "../lib/pricing"
import { closeSheet, openSheet, useSheet } from "../lib/sheet"
import { lookOf } from "../lib/look"
import { hideToast, showToast, useToast } from "../lib/toast"
import type { Catalog, Product } from "../lib/types"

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

/** A soft background colour per category, behind its product photos. */
export const tintOf = (c: Catalog, category: string) => `tint-${Math.max(0, c.categories.findIndex((x) => x.slug === category)) % 6}`

/** "★★★★☆ (21)": only for products with a rating entered in the admin panel. */
export function Stars({ product, long }: { product: Product; long?: boolean }) {
  if (!product.rating || !product.reviews) return null
  const full = Math.round(product.rating)
  return (
    <div class="stars" aria-label={`التقييم ${product.rating} من 5، ${product.reviews} تقييم`}>
      <span aria-hidden="true">{"★".repeat(full) + "☆".repeat(5 - full)}</span>
      <span class="muted">{long ? `${product.rating} · ${product.reviews} تقييم` : `(${product.reviews})`}</span>
    </div>
  )
}

/** Adds a product with one shade or size straight away; with more, opens the bottom panel to choose. */
export function quickAdd(p: Product) {
  if (p.variants.length > 1) return openSheet(p.handle)
  cart.add(p.handle, p.variants[0].title)
  showToast("انضاف للسلة ✓", { href: "/cart", label: "عرض السلة" })
}

function HeartIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"
        fill={on ? "currentColor" : "none"}
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linejoin="round"
      />
    </svg>
  )
}

export function ProductCard({ product, eager, rank }: { product: Product; eager?: boolean; rank?: number }) {
  const c = useCatalog()
  const favs = useFavs()
  const off = percentOff(product)
  const fav = favs.includes(product.handle)
  const best = c.bestSellers?.slice(0, 5).includes(product.handle)
  const tag = best ? "الأكثر مبيعاً" : product.new ? "جديد" : null
  return (
    <div class="card">
      <a class="card-link" href={`/p/${product.handle}`} data-testid={`product-${product.handle}`}>
        <div class={`card-img ${tintOf(c, product.category)}`}>
          <Img id={product.images[0]} alt={product.title} eager={eager} />
          {off ? <span class="badge">{`-${off}%`}</span> : null}
          {rank ? <span class="rank">{`#${rank}`}</span> : tag ? <span class="card-tag">{tag}</span> : null}
        </div>
        <div class="card-body">
          <h3 class="card-title">{product.title}</h3>
          <Stars product={product} />
          <Price product={product} />
        </div>
      </a>
      <div class="card-tools">
        <button
          class={fav ? "fav on" : "fav"}
          aria-pressed={fav}
          aria-label={fav ? `شيل ${product.title} من المفضلة` : `أضف ${product.title} للمفضلة`}
          onClick={() => showToast(toggleFav(product.handle) ? "انضاف للمفضلة ♥" : "انشال من المفضلة", { href: "/account#favs", label: "المفضلة" })}
        >
          <HeartIcon on={fav} />
        </button>
        <button class="plus" aria-label={`أضف ${product.title} للسلة`} onClick={() => quickAdd(product)}>
          +
        </button>
      </div>
    </div>
  )
}

/** Grey shapes in place of products while a list loads. */
export function SkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <div class="grid" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <div class="skel skel-img" />
          <div class="skel skel-line" />
          <div class="skel skel-line short" />
        </div>
      ))}
    </div>
  )
}

/** Grey lines in place of text while it loads. */
export function SkeletonLines({ lines = 3 }: { lines?: number }) {
  return (
    <div class="skel-lines" aria-busy="true" aria-label="جاري التحميل">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} class={i === lines - 1 ? "skel skel-line short" : "skel skel-line"} />
      ))}
    </div>
  )
}

/** Which slide of a sideways-scrolling row is in view (works right-to-left too). */
export function useSlide(ref: RefObject<HTMLElement>) {
  const [i, setI] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const on = () => {
      const w = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? el.clientWidth
      setI(Math.round(Math.abs(el.scrollLeft) / Math.max(1, w)))
    }
    el.addEventListener("scroll", on, { passive: true })
    return () => el.removeEventListener("scroll", on)
  }, [])
  return i
}

export function Dots({ count, on }: { count: number; on: number }) {
  if (count < 2) return null
  return (
    <div class="dots" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} class={i === on ? "on" : ""} />
      ))}
    </div>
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

/** Changes on every add to the cart: used as a key, it restarts the icon's jump. */
function useBump() {
  const [n, setN] = useState(0)
  useEffect(() => onCartAdd(() => setN((x) => x + 1)), [])
  return n
}

/** The page title for the header once the page's own heading scrolled away. */
function titleFor(c: Catalog, path: string) {
  const [, kind, id] = path.split("/")
  if (kind === "c") return c.categories.find((x) => x.slug === id)?.title
  if (kind === "b") return c.brands.find((x) => x.handle === id)?.title
  if (path === "/offers") return "العروض"
  if (path === "/new") return "وصل حديثاً"
  return undefined
}

function useScrolled(limit = 90) {
  const [down, setDown] = useState(false)
  useEffect(() => {
    const on = () => setDown(window.scrollY > limit)
    on()
    window.addEventListener("scroll", on, { passive: true })
    return () => window.removeEventListener("scroll", on)
  }, [])
  return down
}

/** Pages where the category strip helps; on the others the header stays one line. */
const showsCategories = (path: string) => path === "/" || /^\/(c|b)\//.test(path) || path === "/offers" || path === "/new"

export function Header() {
  const catalog = useCatalog()
  const count = useCartCount()
  const bump = useBump()
  const { path, query } = useLocation()
  const down = useScrolled()
  if (path === "/admin") return null
  const title = titleFor(catalog, path)
  const look = lookOf(catalog)
  const cats = showsCategories(path)
  const cls = ["header", down ? "down" : "", cats ? "has-cats" : "", title && down ? "titled" : ""].filter(Boolean).join(" ")
  return (
    <header class={cls}>
      <div class="header-row">
        <a class="logo" href="/" aria-label={`${look.nameAr}، الصفحة الرئيسية`}>
          {look.name}
        </a>
        {title ? (
          <strong class="header-title" aria-hidden={!down}>
            {title}
          </strong>
        ) : null}
        <form class="search" action="/search" role="search">
          <SearchIcon />
          <input name="q" type="search" placeholder="ابحثي عن منتج أو ماركة" aria-label="بحث" value={path === "/search" ? (query.q ?? "") : undefined} />
        </form>
        <a class="account-link" href="/account" aria-label="حسابي" data-testid="account-link">
          <UserIcon />
        </a>
        <a class="cart-link" href="/cart" aria-label={`السلة، ${count} قطعة`} data-testid="cart-link">
          <span key={bump} class={bump ? "jump" : ""}>
            <CartIcon />
          </span>
          {count ? <span class="cart-count">{count}</span> : null}
        </a>
      </div>
      {cats ? (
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
  const bump = useBump()
  const { path } = useLocation()
  if (path === "/admin" || path === "/cart" || path.startsWith("/p/")) return null
  const tab = (href: string, label: string, icon: preact.JSX.Element, on: boolean, badge = 0, jump = 0) => (
    <a href={href} class={on ? "on" : ""} aria-current={on ? "page" : undefined}>
      <span key={jump} class={jump ? "tab-icon jump" : "tab-icon"}>
        {icon}
        {badge ? <span class="cart-count">{badge}</span> : null}
      </span>
      {label}
    </a>
  )
  return (
    <nav class="bottom-nav" aria-label="التنقل">
      {tab("/", "الرئيسية", <HomeIcon />, path === "/")}
      {tab("/categories", "الأقسام", <GridIcon />, path === "/categories" || /^\/(c|b)\//.test(path) || path === "/offers" || path === "/new")}
      {tab("/cart", "السلة", <CartIcon />, false, count, bump)}
      {tab("/account", "حسابي", <UserIcon />, path === "/account")}
    </nav>
  )
}

/** The bottom panel opened by + on a card: choose the shade or size and add, without leaving the page. */
export function SheetHost() {
  const handle = useSheet()
  const c = useCatalog()
  const p = handle ? productByHandle(c, handle) : undefined
  const [variant, setVariant] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!p) return
    setVariant(0)
    box.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closeSheet()
    document.addEventListener("keydown", esc)
    document.documentElement.classList.add("locked")
    return () => {
      document.removeEventListener("keydown", esc)
      document.documentElement.classList.remove("locked")
    }
  }, [handle])
  if (!p) return null
  const v = p.variants[Math.min(variant, p.variants.length - 1)]
  const { now, was } = priceOf(p, v)
  const add = () => {
    cart.add(p.handle, v.title)
    closeSheet()
    showToast(`انضاف للسلة: ${v.title} ✓`, { href: "/cart", label: "عرض السلة" })
  }
  return (
    <div class="sheet-wrap">
      <div class="scrim" onClick={closeSheet} />
      <div class="sheet" role="dialog" aria-modal="true" aria-label={p.title} tabIndex={-1} ref={box}>
        <span class="grab" aria-hidden="true" />
        <div class="sheet-head">
          <a href={`/p/${p.handle}`} class={`sheet-img ${tintOf(c, p.category)}`} onClick={closeSheet}>
            <Img id={p.images[0]} alt="" />
          </a>
          <div>
            <strong>{p.title}</strong>
            <div class="price">
              <span class={was ? "now sale" : "now"}>{iqd(now)}</span>
              {was ? <s class="was">{iqd(was)}</s> : null}
            </div>
            <a class="muted small" href={`/p/${p.handle}`} onClick={closeSheet}>
              تفاصيل المنتج
            </a>
          </div>
          <button class="sheet-close" aria-label="إغلاق" onClick={closeSheet}>
            ×
          </button>
        </div>
        <VariantPicker product={p} on={variant} onPick={setVariant} />
        <button class="btn block" onClick={add} data-testid="sheet-add">
          أضف للسلة
        </button>
      </div>
    </div>
  )
}

/** Shade circles or size buttons, shared by the product page and the bottom panel. */
export function VariantPicker({ product: p, on, onPick }: { product: Product; on: number; onPick: (i: number) => void }) {
  const v = p.variants[Math.min(on, p.variants.length - 1)]
  return (
    <div class="options">
      <span class="label">
        {p.swatches ? "الدرجة: " : "الحجم: "}
        <strong>{v.title}</strong>
      </span>
      <div class="chips">
        {p.variants.map((x, i) =>
          p.swatches ? (
            <button
              key={x.title}
              class={i === on ? "swatch on" : "swatch"}
              style={{ background: p.swatches[x.title] }}
              aria-label={x.title}
              aria-pressed={i === on}
              onClick={() => onPick(i)}
            />
          ) : (
            <button key={x.title} class={i === on ? "chip on" : "chip"} aria-pressed={i === on} onClick={() => onPick(i)}>
              {x.title}
            </button>
          ),
        )}
      </div>
    </div>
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
  const look = lookOf(catalog)
  if (useLocation().path === "/admin") return null
  return (
    <footer class="footer">
      <div class="footer-cols">
        <div>
          <strong>{look.name}</strong>
          <p class="muted">{look.tagline}</p>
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
