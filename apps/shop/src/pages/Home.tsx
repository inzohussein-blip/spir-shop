import { Grid, Img, ProductCard, Section } from "../components/ui"
import { useCatalog } from "../lib/catalog"
import { discountOf } from "../lib/pricing"

export function Home() {
  const c = useCatalog()
  const offers = c.products.filter((p) => discountOf(p) > 0).sort((a, b) => discountOf(b) - discountOf(a))
  const fresh = c.products.filter((p) => p.new)
  return (
    <main>
      <div class="banners" aria-label="العروض الرئيسية">
        {c.banners.map((b, i) => (
          <a key={b.image} class="banner" href={b.link}>
            <Img id={b.image} alt={b.title} wide eager={i === 0} />
          </a>
        ))}
      </div>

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

      <Section title="عروض الأسبوع" href="/offers">
        <div class="strip">
          {offers.slice(0, 10).map((p) => (
            <ProductCard key={p.handle} product={p} />
          ))}
        </div>
      </Section>

      <Section title="ماركات عالمية">
        <div class="brands">
          {c.brands.map((b) => (
            <a key={b.handle} href={`/b/${b.handle}`} class="brand">
              {b.title}
            </a>
          ))}
        </div>
      </Section>

      <Section title="وصل حديثاً" href="/new">
        <Grid products={fresh.slice(0, 8)} />
      </Section>

      <Section title="كل المنتجات">
        <Grid products={c.products.filter((p) => !p.new)} />
      </Section>
    </main>
  )
}
