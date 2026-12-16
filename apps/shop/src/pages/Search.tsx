import { useEffect, useState } from "preact/hooks"
import { useLocation } from "preact-iso"
import { Grid } from "../components/ui"
import { useCatalog } from "../lib/catalog"
import { normalizeAr } from "../lib/format"

/** Search runs on the device over the cached catalog: no request per keystroke. */
export function SearchPage() {
  const c = useCatalog()
  const { query } = useLocation()
  const [q, setQ] = useState("")
  useEffect(() => setQ(query.q ?? ""), [query.q])

  const words = normalizeAr(q).split(/\s+/).filter(Boolean)
  const brandTitle = new Map(c.brands.map((b) => [b.handle, b.title]))
  const catTitle = new Map(c.categories.map((x) => [x.slug, x.title]))
  const results = words.length
    ? c.products.filter((p) => {
        const hay = normalizeAr([p.title, p.description, brandTitle.get(p.brand ?? "") ?? "", catTitle.get(p.category) ?? "", ...p.variants.map((v) => v.title)].join(" "))
        return words.every((w) => hay.includes(w))
      })
    : []

  return (
    <main class="page">
      <h1>البحث</h1>
      <input
        class="input big"
        type="search"
        value={q}
        onInput={(e) => setQ((e.target as HTMLInputElement).value)}
        placeholder="اكتبي اسم المنتج أو الماركة"
        aria-label="بحث"
        data-testid="search-input"
      />
      {words.length ? (
        <>
          <p class="muted">{`${results.length} نتيجة`}</p>
          <Grid products={results} empty="ما لقينا شي. جربي كلمة ثانية." />
        </>
      ) : null}
    </main>
  )
}
