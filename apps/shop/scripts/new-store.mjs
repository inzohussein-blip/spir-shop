// Starts a new, fully separate store from this same code:
//   node scripts/new-store.mjs <id> "<Latin name>" "<Arabic name>"
// Writes stores/<id>/catalog.json (name, look, one category, no products yet) and
// stores/<id>/images/, then prints the Cloudflare steps: its own database, photo
// bucket and Worker. Nothing is shared with any other store.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"

const [id, name, nameAr] = process.argv.slice(2)
if (!id || !/^[a-z][a-z0-9-]{1,30}$/.test(id) || !name || !nameAr) {
  console.error('usage: node scripts/new-store.mjs <id: lowercase a-z 0-9 -> "<Latin name>" "<Arabic name>"')
  process.exit(1)
}
const dir = new URL(`../stores/${id}/`, import.meta.url)
if (existsSync(new URL("catalog.json", dir))) {
  console.error(`stores/${id}/catalog.json already exists`)
  process.exit(1)
}
const spir = JSON.parse(readFileSync(new URL("../data/catalog.json", import.meta.url), "utf8"))
const catalog = {
  settings: spir.settings,
  categories: [{ slug: "all", title: "كل المنتجات" }],
  brands: [],
  banners: [],
  products: [],
  look: { ...spir.look, name, nameAr, tagline: "", home: spir.look.home.map((b) => ({ ...b })) },
}
mkdirSync(new URL("images/", dir), { recursive: true })
writeFileSync(new URL("images/.gitkeep", dir), "")
writeFileSync(new URL("catalog.json", dir), JSON.stringify(catalog, null, 2) + "\n")

const w = `${id}-shop`
console.log(`stores/${id}/ ready. Next, once (logged-in wrangler):

1. npx wrangler d1 create ${w}
   npx wrangler r2 bucket create ${w}-media
2. Add to wrangler.jsonc, inside "env" (put the database_id printed in step 1):
     "${id}": {
       "name": "${w}",
       "r2_buckets": [{ "binding": "MEDIA", "bucket_name": "${w}-media" }],
       "d1_databases": [{ "binding": "DB", "database_name": "${w}", "database_id": "<id from step 1>", "migrations_dir": "migrations" }]
     }
3. npx wrangler d1 migrations apply DB --env ${id} --remote
   npx wrangler d1 execute DB --env ${id} --remote --command "INSERT INTO store (key, value) VALUES ('setup_code', '\\"<a secret code>\\"')"
   (the owner signs up once with this code at /admin; it is then deleted)
4. STORE=${id} npm run build && STORE=${id} npm run media:remote
   npx wrangler deploy --env ${id}
5. Its own domain: Cloudflare > Workers > ${w} > Domains.
`)
