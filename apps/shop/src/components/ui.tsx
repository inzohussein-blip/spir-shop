import type { ComponentChildren, RefObject } from "preact"
import { useEffect, useRef, useState } from "preact/hooks"
import { useLocation } from "preact-iso"
import { media, productByHandle, useCatalog } from "../lib/catalog"
import { cart, onCartAdd, useCart } from "../lib/cart"
import { toggleFav, useFavs } from "../lib/favs"
import { iqd } from "../lib/format"
import { percentOff, priceOf, totals } from "../lib/pricing"
import { closeSheet, openSheet, useSheet } from "../lib/sheet"
import { channels, infoOf, PAGES } from "../lib/info"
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

/** Line icons (paths drawn on a 24 by 24 grid). Their line weight follows the store's icon setting. */
const ICONS: Record<string, string> = {
  whatsapp: "M4.5 19.5 5.6 16A8 8 0 1 1 8.3 18.6L4.5 19.5ZM9.2 8.6c.2 2.9 2.6 5.6 5.9 6.3l1-1.4-1.9-1-1 .8c-.9-.4-1.9-1.3-2.4-2.4l.8-1-1-1.9-1.4 1.6Z",
  phone: "M6.5 4h3l1.5 4-2 1.3a10 10 0 0 0 5.7 5.7L16 13l4 1.5v3A2.5 2.5 0 0 1 17.3 20 14 14 0 0 1 4 6.7 2.5 2.5 0 0 1 6.5 4Z",
  instagram: "M7.5 3.8h9a3.7 3.7 0 0 1 3.7 3.7v9a3.7 3.7 0 0 1-3.7 3.7h-9a3.7 3.7 0 0 1-3.7-3.7v-9a3.7 3.7 0 0 1 3.7-3.7ZM12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2ZM16.9 7.1h.01",
  tiktok: "M13.5 4v10.6a3.1 3.1 0 1 1-3.1-3.1M13.5 4c.4 2.4 2.1 4 4.6 4.2",
  facebook: "M14.5 20v-7h2.4l.4-2.8h-2.8V8.5c0-.8.3-1.4 1.4-1.4h1.5V4.6a19 19 0 0 0-2.2-.1c-2.2 0-3.6 1.3-3.6 3.7v2H9.2V13h2.4v7",
  telegram: "M20 5 3.8 11.3l5 1.7M20 5l-2.6 14-6.2-4.6M20 5 8.8 13l.6 5.2 2-3",
  email: "M4 6.5h16v11H4zM4.5 7l7.5 6 7.5-6",
  truck: "M3.5 7h10v9h-10zM13.5 10h3.8l3.2 3.2V16h-7M7 18.5a1.6 1.6 0 1 0 0-.1M17 18.5a1.6 1.6 0 1 0 0-.1",
  cash: "M3.5 7h17v10h-17zM12 9.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8M6.5 10v.01M17.5 14v.01",
  check: "M12 3.8 18.8 6.5v5c0 4.2-2.9 7.3-6.8 8.7-3.9-1.4-6.8-4.5-6.8-8.7v-5L12 3.8ZM9 12l2.2 2.2L15.2 10",
  box: "M4 7.5 12 4l8 3.5v9L12 20l-8-3.5v-9ZM4 7.5l8 3.5 8-3.5M12 11v9",
  heart: "M12 19.5S4.5 15 4.5 9.6A3.9 3.9 0 0 1 12 7.8a3.9 3.9 0 0 1 7.5 1.8C19.5 15 12 19.5 12 19.5Z",
  moon: "M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z",
  lock: "M6 10.5h12V20H6zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14v2.5",
  help: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM9.6 9.5a2.5 2.5 0 1 1 3.3 2.4c-.6.3-.9.7-.9 1.4v.4M12 16.5v.01",
  logout: "M10 5H5.5v14H10M14 8l-4 4 4 4M10 12h9.5",
  pin: "M12 20.5s-6-5.6-6-10.5a6 6 0 0 1 12 0c0 4.9-6 10.5-6 10.5ZM12 7.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8",
  edit: "M5 19h3.5L18.5 9 15 5.5 5 15.5V19ZM13 7.5l3.5 3.5",
  shield: "M12 3.8 18.8 6.5v5c0 4.2-2.9 7.3-6.8 8.7-3.9-1.4-6.8-4.5-6.8-8.7v-5L12 3.8Z",
  store: "M4 9.5 5.5 4.5h13L20 9.5M4 9.5c0 1.5 1.2 2.5 2.7 2.5s2.6-1 2.6-2.5c0 1.5 1.2 2.5 2.7 2.5s2.7-1 2.7-2.5c0 1.5 1.1 2.5 2.6 2.5S20 11 20 9.5M5.5 12v7.5h13V12M10 19.5v-4.5h4v4.5",
  chart: "M4.5 19.5h15M7 16v-5M11 16V7.5M15 16v-3.5M19 16V9",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6",
  chev: "M14 6l-6 6 6 6",
  clock: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 7.5V12l3 2",
  trash: "M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10.5 10.5v6M13.5 10.5v6",
  repeat: "M5 11a7 7 0 0 1 12.2-4.7L19 8M19 4v4h-4M19 13a7 7 0 0 1-12.2 4.7L5 16M5 20v-4h4",
}

export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" class="ico">
      <path d={ICONS[name] ?? ""} fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  )
}

export const ChannelIcon = ({ id }: { id: string }) => <Icon name={id} size={24} />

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

/** The site footer: what the store is, help and policy pages, contact links and the payment promise. */
export function Footer() {
  const catalog = useCatalog()
  const look = lookOf(catalog)
  const info = infoOf(catalog)
  if (useLocation().path === "/admin") return null
  const links = channels(info)
  const social = links.filter((l) => l.id !== "phone" && l.id !== "email")
  const s = catalog.settings
  const col = (title: string, items: { href: string; label: string }[]) => (
    <nav class="footer-col" aria-label={title}>
      <h2>{title}</h2>
      {items.map((x) => (
        <a key={x.href} href={x.href}>
          {x.label}
        </a>
      ))}
    </nav>
  )
  return (
    <footer class="footer">
      <ul class="promises">
        <li>
          <Icon name="cash" />
          <span>
            <strong>الدفع عند الاستلام</strong>
            <span class="muted small">بدون أي دفعة مقدّمة</span>
          </span>
        </li>
        <li>
          <Icon name="truck" />
          <span>
            <strong>توصيل لكل المحافظات</strong>
            <span class="muted small">{s.freeDeliveryOver ? `مجاني فوق ${iqd(s.freeDeliveryOver)}` : "نوصل لباب البيت"}</span>
          </span>
        </li>
        <li>
          <Icon name="phone" />
          <span>
            <strong>نأكد طلبك بالهاتف</strong>
            <span class="muted small">قبل ما نرسله</span>
          </span>
        </li>
      </ul>
      <div class="footer-cols">
        <div class="footer-brand">
          <a class="logo" href="/">
            {look.name}
          </a>
          {look.tagline ? <p class="muted">{look.tagline}</p> : null}
          {social.length ? (
            <div class="social">
              {social.map((l) => (
                <a key={l.id} href={l.href} target="_blank" rel="noopener" aria-label={l.label} title={l.label}>
                  <ChannelIcon id={l.id} />
                </a>
              ))}
            </div>
          ) : null}
        </div>
        {col("تسوّقي", [
          { href: "/offers", label: "العروض" },
          { href: "/new", label: "وصل حديثاً" },
          ...catalog.categories.slice(0, 5).map((c) => ({ href: `/c/${c.slug}`, label: c.title })),
          { href: "/categories", label: "كل الأقسام والماركات" },
        ])}
        {col("المساعدة", [...PAGES.filter((p) => p.group === "help").map((p) => ({ href: p.path, label: p.title })), { href: "/account", label: "حسابي وطلباتي" }])}
        {col(
          "عن المتجر",
          PAGES.filter((p) => p.group === "about").map((p) => ({ href: p.path, label: p.title })),
        )}
      </div>
      <div class="footer-end">
        <span>{`© ${new Date().getFullYear()} ${look.nameAr}. كل الحقوق محفوظة.`}</span>
        <span class="footer-legal">
          <a href="/privacy">الخصوصية</a>
          <a href="/terms">الشروط</a>
          <a href="/returns">الإرجاع</a>
        </span>
      </div>
    </footer>
  )
}
