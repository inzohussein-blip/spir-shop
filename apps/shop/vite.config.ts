import { existsSync, readdirSync, readFileSync } from "node:fs"
import { defineConfig } from "vite"
import preact from "@preact/preset-vite"
import type { Catalog } from "./src/lib/types"

/**
 * `npm run data` writes public/data/catalog.json first. The build renders every
 * page to static HTML from it; the browser later loads the same file, by version.
 */
const catalog = JSON.parse(readFileSync(new URL("./public/data/catalog.json", import.meta.url), "utf8")) as Catalog
globalThis.__SPIR_CATALOG__ = catalog
globalThis.__SPIR_SITE__ = (process.env.SITE_URL ?? "").replace(/\/$/, "")

// Photos built by `npm run images` ship inside the site (/m/...): static files cost
// no Worker request. Photos added later from the admin panel come from R2 via /img.
const store = (process.env.STORE ?? "").trim() // see scripts/store.mjs
const mediaDir = new URL(store ? `./build/${store}/media/` : "./build/media/", import.meta.url)
const staticMedia = existsSync(mediaDir)
  ? [...new Set(readdirSync(mediaDir).filter((f) => f.endsWith(".webp")).map((f) => f.replace(/-\d+\.webp$/, "")))].sort()
  : []

export default defineConfig({
  define: {
    __CATALOG_VERSION__: JSON.stringify(catalog.version),
    __MEDIA_BASE__: JSON.stringify((process.env.VITE_MEDIA_BASE ?? "/img").replace(/\/$/, "")),
    __STATIC_MEDIA__: JSON.stringify(staticMedia),
  },
  plugins: [
    preact({
      prerender: {
        enabled: true,
        renderTarget: "#app",
        additionalPrerenderRoutes: ["/404", "/categories", "/search", "/cart", "/account", "/admin", "/about", "/contact", "/shipping", "/returns", "/faq", "/privacy", "/terms", ...catalog.products.map((p) => `/p/${p.handle}`)],
      },
    }),
  ],
  build: { target: "es2020", assetsInlineLimit: 0 },
})
