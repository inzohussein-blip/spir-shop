import { Img } from "../components/ui"
import { useCatalog } from "../lib/catalog"
import { discountOf } from "../lib/pricing"

/** Every way into the catalog on one page: offers, new, categories and brands. */
export function CategoriesPage() {
  const c = useCatalog()
  const tile = (href: string, title: string, image: string | undefined, count: number) => (
    <a key={href} class="cat-tile" href={href}>
      <span class="cat-img">{image ? <Img id={image} alt="" /> : null}</span>
      <span class="cat-text">
        <strong>{title}</strong>
        <span class="muted small">{`${count} منتج`}</span>
      </span>
    </a>
  )
  const offers = c.products.filter((p) => discountOf(p) > 0)
  const fresh = c.products.filter((p) => p.new)
  return (
    <main class="page">
      <h1>الأقسام</h1>
      <div class="cat-grid">
        {tile("/offers", "العروض", offers[0]?.images[0], offers.length)}
        {tile("/new", "وصل حديثاً", fresh[0]?.images[0], fresh.length)}
        {c.categories.map((cat) => {
          const list = c.products.filter((p) => p.category === cat.slug)
          return tile(`/c/${cat.slug}`, cat.title, list[0]?.images[0], list.length)
        })}
      </div>
      <h2 class="h3">الماركات</h2>
      <div class="brands">
        {c.brands.map((b) => (
          <a key={b.handle} href={`/b/${b.handle}`} class="brand">
            {b.title}
          </a>
        ))}
      </div>
    </main>
  )
}
