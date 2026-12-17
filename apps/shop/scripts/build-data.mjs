// Validates data/catalog.json and publishes it as a static file with a content version.
// The app asks /data/version.json (tiny, not cached) and loads the catalog only when it changed.
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dataDir, store } from "./store.mjs"

const root = new URL("..", import.meta.url)
// CATALOG_URL=https://<site> builds the pages from the catalog published in the admin panel
// (photos are then already on R2). Without it, data/catalog.json and data/images are used.
const live = process.env.CATALOG_URL?.replace(/\/$/, "")
let src
if (live) {
  const { catalog } = await (await fetch(`${live}/data/version.json`)).json()
  src = await (await fetch(`${live}/data/catalog.json?v=${catalog}`)).json()
  console.log(`using the published catalog ${catalog} from ${live}`)
} else {
  src = JSON.parse(readFileSync(new URL("catalog.json", dataDir), "utf8"))
  if (store) console.log(`store: ${store}`)
}
const errors = []
const handles = new Set()
const cats = new Set(src.categories.map((c) => c.slug))
const brands = new Set(src.brands.map((b) => b.handle))
for (const p of src.products) {
  const at = `product ${p.handle}`
  if (!/^[a-z0-9-]+$/.test(p.handle)) errors.push(`${at}: handle must be a-z 0-9 -`)
  if (handles.has(p.handle)) errors.push(`${at}: duplicate handle`)
  handles.add(p.handle)
  if (!cats.has(p.category)) errors.push(`${at}: unknown category ${p.category}`)
  if (p.brand && !brands.has(p.brand)) errors.push(`${at}: unknown brand ${p.brand}`)
  if (!p.variants?.length) errors.push(`${at}: no variants`)
  for (const v of p.variants ?? []) if (!(Number.isInteger(v.price) && v.price > 0)) errors.push(`${at}: bad price for ${v.title}`)
  if (p.sale != null && !(p.sale > 0 && p.sale < p.variants[0].price)) errors.push(`${at}: sale must be below the first price`)
  if (!p.images?.length) errors.push(`${at}: no images`)
  if (!live) for (const img of p.images ?? []) if (!existsSync(new URL(`images/${img}.jpg`, dataDir))) errors.push(`${at}: missing data/images/${img}.jpg`)
}
if (!live) for (const b of src.banners) if (!existsSync(new URL(`images/${b.image}.jpg`, dataDir))) errors.push(`banner: missing data/images/${b.image}.jpg`)
if (errors.length) {
  console.error(errors.join("\n"))
  process.exit(1)
}

const { version: _old, ...body } = src
const version = createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 10)
const out = new URL("public/data/", root)
mkdirSync(out, { recursive: true })
writeFileSync(new URL("catalog.json", out), JSON.stringify({ version, ...body }))
writeFileSync(new URL("version.json", out), JSON.stringify({ catalog: version }))
console.log(`catalog ${version}: ${src.products.length} products`)
