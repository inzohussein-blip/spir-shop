import { useEffect, useRef, useState } from "preact/hooks"
import { useLocation, useRoute } from "preact-iso"
import { Dots, Grid, Img, Stars, tintOf, useSlide, VariantPicker } from "../components/ui"
import { productByHandle, useCatalog } from "../lib/catalog"
import { cart } from "../lib/cart"
import { iqd } from "../lib/format"
import { percentOff, priceOf } from "../lib/pricing"
import { showToast } from "../lib/toast"
import { NotFound } from "./NotFound"

/** Keyed by handle: moving to another product starts with its first shade or size. */
export function ProductPage() {
  const { params } = useRoute()
  return <ProductView key={params.handle} handle={params.handle} />
}

function ProductView({ handle }: { handle: string }) {
  const { route } = useLocation()
  const c = useCatalog()
  const p = productByHandle(c, handle)
  const [variant, setVariant] = useState(0)
  const [added, setAdded] = useState(false)
  // The bottom buy bar shows once the page's own buttons scroll out of view.
  const actions = useRef<HTMLDivElement>(null)
  const gallery = useRef<HTMLDivElement>(null)
  const slide = useSlide(gallery)
  const [bar, setBar] = useState(false)
  useEffect(() => {
    const el = actions.current
    if (!el || !("IntersectionObserver" in window)) return
    const io = new IntersectionObserver(([e]) => setBar(!e.isIntersecting && e.boundingClientRect.top < 0))
    io.observe(el)
    return () => io.disconnect()
  }, [])
  if (!p) return <NotFound />

  const v = p.variants[Math.min(variant, p.variants.length - 1)]
  const { now, was } = priceOf(p, v)
  const off = percentOff(p)
  const brand = c.brands.find((b) => b.handle === p.brand)
  const category = c.categories.find((x) => x.slug === p.category)
  const related = c.products.filter((x) => x.category === p.category && x.handle !== p.handle).slice(0, 8)
  const single = p.variants.length === 1 && v.title === "قياسي"
  const days = c.settings.deliveryDays

  const add = () => {
    cart.add(p.handle, v.title)
    setAdded(true)
    setTimeout(() => setAdded(false), 1800)
    showToast(single ? "انضاف للسلة ✓" : `انضاف للسلة: ${v.title} ✓`, { href: "/cart", label: "عرض السلة" })
  }
  const buyNow = () => {
    cart.add(p.handle, v.title)
    route("/cart")
  }

  return (
    <main class="page">
      <nav class="crumbs" aria-label="المسار">
        <a href="/">الرئيسية</a>
        {category ? <a href={`/c/${category.slug}`}>{category.title}</a> : null}
      </nav>
      <div class="product">
        <div class="gallery-box">
          <div class={`gallery ${tintOf(c, p.category)}`} aria-label="صور المنتج" ref={gallery}>
            {p.images.map((img, i) => (
              <Img key={img} id={img} alt={i === 0 ? p.title : ""} eager={i === 0} class="gallery-img" />
            ))}
          </div>
          <Dots count={p.images.length} on={slide} />
        </div>
        <div class="info">
          {brand ? (
            <a class="brand-link" href={`/b/${brand.handle}`}>
              {brand.title}
            </a>
          ) : null}
          <h1>{p.title}</h1>
          <Stars product={p} long />
          <div class="price price-lg">
            <span class={was ? "now sale" : "now"} data-testid="price">
              {iqd(now)}
            </span>
            {was ? <s class="was">{iqd(was)}</s> : null}
            {off ? <span class="badge static">{`-${off}%`}</span> : null}
          </div>

          {!single ? <VariantPicker product={p} on={variant} onPick={setVariant} /> : null}

          <div class="actions" ref={actions}>
            <button class="btn" onClick={add} data-testid="add-to-cart">
              {added ? "انضافت للسلة ✓" : "أضف للسلة"}
            </button>
            <button class="btn ghost" onClick={buyNow} data-testid="buy-now">
              اشتري الآن
            </button>
          </div>
          <div class="perks">
            {days ? (
              <p class="ship">
                {"التوصيل لبغداد خلال "}
                <strong>{`${days.baghdad} يوم`}</strong>
                {"، وباقي المحافظات "}
                <strong>{`${days.other} أيام`}</strong>
              </p>
            ) : null}
            <ul>
              <li>الدفع عند الاستلام</li>
              <li>{`توصيل مجاني للطلبات فوق ${iqd(c.settings.freeDeliveryOver)}`}</li>
              <li>منتجات أصلية</li>
            </ul>
          </div>
          <details class="fold" open>
            <summary>الوصف</summary>
            <p>{p.description}</p>
          </details>
          {p.usage ? (
            <details class="fold">
              <summary>طريقة الاستعمال</summary>
              <p class="pre">{p.usage}</p>
            </details>
          ) : null}
        </div>
      </div>
      {related.length ? (
        <section class="section">
          <div class="section-head">
            <h2>قد يعجبك أيضاً</h2>
          </div>
          <Grid products={related} />
        </section>
      ) : null}
      <div class={bar ? "buybar on" : "buybar"} aria-hidden="true">
        <div class="price">
          <span class={was ? "now sale" : "now"}>{iqd(now)}</span>
          {was ? <s class="was">{iqd(was)}</s> : null}
        </div>
        <button class="btn" tabIndex={-1} onClick={add}>
          {added ? "انضافت ✓" : "أضف للسلة"}
        </button>
      </div>
    </main>
  )
}
