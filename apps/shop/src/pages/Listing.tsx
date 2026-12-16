import { useState } from "preact/hooks"
import { useRoute } from "preact-iso"
import { Grid } from "../components/ui"
import { useCatalog } from "../lib/catalog"
import { discountOf, priceOf } from "../lib/pricing"
import type { Product } from "../lib/types"
import { NotFound } from "./NotFound"

type Sort = "default" | "low" | "high" | "off"

const SORTS: { value: Sort; label: string }[] = [
  { value: "default", label: "المقترح" },
  { value: "low", label: "الأقل سعراً" },
  { value: "high", label: "الأعلى سعراً" },
  { value: "off", label: "أكبر خصم" },
]

function sorted(list: Product[], sort: Sort) {
  const by = {
    default: () => 0,
    low: (a: Product, b: Product) => priceOf(a).now - priceOf(b).now,
    high: (a: Product, b: Product) => priceOf(b).now - priceOf(a).now,
    off: (a: Product, b: Product) => discountOf(b) - discountOf(a),
  }[sort]
  return [...list].sort(by)
}

/** A product list with sorting and a brand filter. Everything runs on the device. */
function ListingView({ title, intro, products, brandFilter = true }: { title: string; intro?: string; products: Product[]; brandFilter?: boolean }) {
  const c = useCatalog()
  const [sort, setSort] = useState<Sort>("default")
  const [brand, setBrand] = useState<string | null>(null)
  const brands = brandFilter ? c.brands.filter((b) => products.some((p) => p.brand === b.handle)) : []
  const shown = sorted(brand ? products.filter((p) => p.brand === brand) : products, sort)
  return (
    <main class="page">
      <h1>{title}</h1>
      {intro ? <p class="muted">{intro}</p> : null}
      {brands.length > 1 ? (
        <div class="chips scroll" role="group" aria-label="الماركة">
          <button class={!brand ? "chip on" : "chip"} aria-pressed={!brand} onClick={() => setBrand(null)}>
            الكل
          </button>
          {brands.map((b) => (
            <button key={b.handle} class={brand === b.handle ? "chip on" : "chip"} aria-pressed={brand === b.handle} onClick={() => setBrand(b.handle)}>
              {b.title}
            </button>
          ))}
        </div>
      ) : null}
      <div class="toolbar">
        <span class="count">{`${shown.length} منتج`}</span>
        <label class="sort">
          <span>ترتيب</span>
          <select value={sort} onChange={(e) => setSort((e.target as HTMLSelectElement).value as Sort)}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Grid products={shown} />
    </main>
  )
}

export function CategoryPage() {
  const { params } = useRoute()
  const c = useCatalog()
  const cat = c.categories.find((x) => x.slug === params.slug)
  if (!cat) return <NotFound />
  return <ListingView title={cat.title} products={c.products.filter((p) => p.category === cat.slug)} />
}

export function BrandPage() {
  const { params } = useRoute()
  const c = useCatalog()
  const b = c.brands.find((x) => x.handle === params.handle)
  if (!b) return <NotFound />
  return <ListingView title={b.title} intro={`منتجات ${b.title} الأصلية، بلد المنشأ: ${b.origin}.`} products={c.products.filter((p) => p.brand === b.handle)} brandFilter={false} />
}

export function OffersPage() {
  const c = useCatalog()
  return <ListingView title="العروض" intro="خصومات على منتجات مختارة لفترة محدودة." products={c.products.filter((p) => discountOf(p) > 0)} />
}

export function NewPage() {
  const c = useCatalog()
  return <ListingView title="وصل حديثاً" products={c.products.filter((p) => p.new)} />
}
