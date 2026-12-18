// Writes build/seed.sql: loads data/catalog.json into D1 (products + store settings).
// Safe to run again: existing products and settings are kept (INSERT OR IGNORE).
//   npm run seed:local   fills the database `wrangler dev` uses
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dataDir } from "./store.mjs"

const root = new URL("..", import.meta.url)
const c = JSON.parse(readFileSync(new URL("catalog.json", dataDir), "utf8"))
const q = (s) => `'${String(s).replace(/'/g, "''")}'`
const now = Date.now()
const lines = [
  ...["categories", "brands", "banners", "settings", "look", "info"].filter((k) => c[k]).map((k) => `INSERT OR IGNORE INTO store (key, value) VALUES (${q(k)}, ${q(JSON.stringify(c[k]))});`),
  ...c.products.map((p, i) => `INSERT OR IGNORE INTO products (handle, data, status, sort, updated_at) VALUES (${q(p.handle)}, ${q(JSON.stringify(p))}, 'active', ${i}, ${now});`),
]
mkdirSync(new URL("build/", root), { recursive: true })
writeFileSync(new URL("build/seed.sql", root), lines.join("\n") + "\n")
console.log(`build/seed.sql: ${c.products.length} products`)
