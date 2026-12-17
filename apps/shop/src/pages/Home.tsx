import { useEffect, useRef, useState } from "preact/hooks"
import { Dots, Grid, Img, ProductCard, Section, useSlide } from "../components/ui"
import { productByHandle, useCatalog } from "../lib/catalog"
import { lookOf } from "../lib/look"
import { discountOf } from "../lib/pricing"
import type { HomeBlock, Product } from "../lib/types"

const two = (n: number) => String(n).padStart(2, "0")

/** "تنتهي بعد 02:14:37": shown only on the device (the static page cannot know the time). */
function Countdown({ ends }: { ends: number }) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  if (now === null || ends <= now) return null
  const s = Math.floor((ends - now) / 1000)
  const d = Math.floor(s / 86400)
  const parts = [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60]
  return (
    <a class="countdown" href="/offers">
      <span>
        <strong>العروض</strong> تنتهي بعد
      </span>
      <span class="clock" aria-label={`${d ? `${d} يوم و` : ""}${parts[0]} ساعة و${parts[1]} دقيقة`}>
        {d ? <b>{`${d} يوم`}</b> : null}
        {parts.map((n, i) => (
          <b key={i}>{two(n)}</b>
        ))}
      </span>
    </a>
  )
}

export function Home() {
  const c = useCatalog()
  const offers = c.products.filter((p) => discountOf(p) > 0).sort((a, b) => discountOf(b) - discountOf(a))
  const fresh = c.products.filter((p) => p.new)
  const best = (c.bestSellers ?? []).map((h) => productByHandle(c, h)).filter((p): p is Product => !!p)
  const look = lookOf(c)
  const banners = useRef<HTMLDivElement>(null)
  const slide = useSlide(banners)
  const blocks: Record<HomeBlock, () => preact.JSX.Element | null> = {
    banners: () =>
      c.banners.length ? (
        <>
          <div class="banners" aria-label="العروض الرئيسية" ref={banners}>
            {c.banners.map((b, i) => (
              <a key={b.image} class="banner" href={b.link}>
                <Img id={b.image} alt={b.title} wide eager={i === 0} />
              </a>
            ))}
          </div>
          <Dots count={c.banners.length} on={slide} />
        </>
      ) : null,
    countdown: () => (c.settings.saleEndsAt ? <Countdown ends={c.settings.saleEndsAt} /> : null),
    categories: () => (
      <div class="tiles">
        {c.categories.map((cat) => {
          const p = c.products.find((x) => x.category === cat.slug)
          return (
            <a key={cat.slug} class="tile" href={`/c/${cat.slug}`}>
              {p ? <Img id={p.images[0]} alt="" class="tile-img" /> : null}
              <span>{cat.title}</span>
            </a>
          )
        })}
      </div>
    ),
    offers: () =>
      offers.length ? (
        <Section title="عروض الأسبوع" href="/offers">
          <div class="strip">
            {offers.slice(0, 10).map((p) => (
              <ProductCard key={p.handle} product={p} />
            ))}
          </div>
        </Section>
      ) : null,
    best: () =>
      best.length >= 3 ? (
        <Section title="الأكثر مبيعاً">
          <div class="strip">
            {best.map((p, i) => (
              <ProductCard key={p.handle} product={p} rank={i + 1} />
            ))}
          </div>
        </Section>
      ) : null,
    brands: () =>
      c.brands.length ? (
        <Section title="ماركات عالمية">
          <div class="brands">
            {c.brands.map((b) => (
              <a key={b.handle} href={`/b/${b.handle}`} class="brand">
                {b.title}
              </a>
            ))}
          </div>
        </Section>
      ) : null,
    new: () =>
      fresh.length ? (
        <Section title="وصل حديثاً" href="/new">
          <Grid products={fresh.slice(0, 8)} />
        </Section>
      ) : null,
    // with "وصل حديثاً" on the page, its products are not repeated here
    all: () => {
      const showsNew = look.home.some((h) => h.id === "new" && h.on)
      return (
        <Section title="كل المنتجات">
          <Grid products={showsNew ? c.products.filter((p) => !p.new) : c.products} />
        </Section>
      )
    },
  }
  return (
    <main>
      {look.home
        .filter((h) => h.on)
        .map((h) => {
          const el = blocks[h.id]()
          return el ? <div key={h.id} class={`home-${h.id}`}>{el}</div> : null
        })}
    </main>
  )
}
