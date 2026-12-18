// Runs after `vite build`: 404 page, robots.txt (known bots only), sitemap.xml, llms.txt, _headers.
import { createHash } from "node:crypto"
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import sharp from "sharp"
import { mediaDir } from "./store.mjs"

const dist = new URL("../dist/", import.meta.url)
const catalog = JSON.parse(readFileSync(new URL("data/catalog.json", dist), "utf8"))
const site = (process.env.SITE_URL ?? "").replace(/\/$/, "")
const write = (name, text) => writeFileSync(new URL(name, dist), text)

// The store's name, colours and default light/dark (set in the admin panel, published in the catalog).
const look = { name: "SPIR", nameAr: "سبير", tagline: "", accent: "#e8336d", mode: "light", ...(catalog.look ?? {}) }
const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch])

// Visitors who never chose light or dark get the store's default from the first paint.
const htmlFiles = (dir) => readdirSync(dir).flatMap((f) => {
  const p = new URL(f, dir)
  return statSync(p).isDirectory() ? htmlFiles(new URL(`${f}/`, dir)) : f.endsWith(".html") ? [p] : []
})
if (["light", "dark", "auto"].includes(look.mode)) {
  for (const f of htmlFiles(dist)) writeFileSync(f, readFileSync(f, "utf8").replace('"light" /* store-mode */', `"${look.mode}" /* store-mode */`))
}

// App name and icon for "add to home screen", from the store's look.
const manifest = JSON.parse(readFileSync(new URL("manifest.webmanifest", dist), "utf8"))
Object.assign(manifest, { name: look.nameAr, short_name: look.nameAr, description: look.tagline || `متجر ${look.nameAr}` })
write("manifest.webmanifest", JSON.stringify(manifest, null, 2) + "\n")
const iconSvg = (pad) => {
  const size = Math.min(150, Math.floor(900 / Math.max(3, look.name.length)))
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${pad ? 0 : 112}" fill="#17151a"/><text x="256" y="${256 + size * 0.42}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="800" letter-spacing="${Math.round(size / 11)}" fill="#fff" text-anchor="middle">${esc(look.name)}</text><circle cx="${pad ? 380 : 396}" cy="${pad ? 186 : 170}" r="22" fill="${look.accent}"/></svg>`
}
write("icons/icon.svg", iconSvg(false))
await sharp(Buffer.from(iconSvg(false))).resize(192).png().toFile(new URL("icons/icon-192.png", dist).pathname)
await sharp(Buffer.from(iconSvg(false))).resize(512).png().toFile(new URL("icons/icon-512.png", dist).pathname)
await sharp(Buffer.from(iconSvg(true))).resize(512).png().toFile(new URL("icons/icon-maskable-512.png", dist).pathname)

// A new service worker per build: it drops pages cached by the previous one.
const swPath = new URL("sw.js", dist)
const build = createHash("sha256").update(readFileSync(new URL("index.html", dist))).update(catalog.version).digest("hex").slice(0, 10)
writeFileSync(swPath, readFileSync(swPath, "utf8").replace("__BUILD__", build))

// Built photos ship as static files under /m (see vite.config.ts): no Worker request per photo.
const media = mediaDir
if (existsSync(media)) cpSync(media, new URL("m/", dist), { recursive: true })

// Cloudflare serves /404.html with status 404 for paths that match nothing.
if (existsSync(new URL("404/index.html", dist))) {
  renameSync(new URL("404/index.html", dist), new URL("404.html", dist))
  rmSync(new URL("404", dist), { recursive: true })
}

// Search engines and the AI assistants people use are welcome; everything else is asked to stay out.
// robots.txt is a request: the WAF rules in docs/cloudflare-architecture.md enforce it.
export const ALLOWED_BOTS = [
  "Googlebot", "Googlebot-Image", "Bingbot", "Applebot", "YandexBot", "DuckDuckBot",
  "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot",
  "PerplexityBot", "Perplexity-User", "Google-Extended",
  "facebookexternalhit", "Twitterbot", "TelegramBot", "WhatsApp",
]
write(
  "robots.txt",
  [
    ...ALLOWED_BOTS.map((b) => `User-agent: ${b}`),
    "Disallow: /api/",
    "Disallow: /cart",
    "Disallow: /account",
    "Disallow: /admin",
    "Disallow: /search",
    "Allow: /",
    "",
    "User-agent: *",
    "Disallow: /",
    ...(site ? ["", `Sitemap: ${site}/sitemap.xml`] : []),
    "",
  ].join("\n"),
)

// the store's own pages (src/lib/info.ts)
const infoPages = ["/about", "/contact", "/shipping", "/returns", "/faq", "/privacy", "/terms"]
const pages = ["/", "/offers", "/new", ...infoPages, ...catalog.categories.map((c) => `/c/${c.slug}`), ...catalog.brands.map((b) => `/b/${b.handle}`), ...catalog.products.map((p) => `/p/${p.handle}`)]
if (site) {
  write(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${site}${p}</loc></url>`).join("\n")}\n</urlset>\n`,
  )
}

// A plain summary for AI assistants, so they read one small file instead of crawling every page.
const iqd = (n) => `${new Intl.NumberFormat("en-US").format(n)} IQD`
const link = (p) => `${site}${p}`
write(
  "llms.txt",
  [
    `# ${look.name} (${look.nameAr})`,
    "",
    `> ${look.tagline || "متجر في العراق. توصيل لكل المحافظات والدفع عند الاستلام."}`,
    "",
    `التوصيل: بغداد ${iqd(catalog.settings.delivery.baghdad)}، باقي المحافظات ${iqd(catalog.settings.delivery.other)}، مجاني فوق ${iqd(catalog.settings.freeDeliveryOver)}.`,
    "",
    "## الأقسام",
    ...catalog.categories.map((c) => `- [${c.title}](${link(`/c/${c.slug}`)})`),
    "",
    "## المنتجات",
    ...catalog.products.map((p) => `- [${p.title}](${link(`/p/${p.handle}`)}): ${iqd(p.sale ?? p.variants[0].price)}`),
    "",
  ].join("\n"),
)

// Cache rules for static files. HTML keeps Cloudflare's default (revalidate with ETag);
// the service worker serves it from the device between visits.
write(
  "_headers",
  [
    "/assets/*",
    "  Cache-Control: public, max-age=31536000, immutable",
    "/data/catalog.json",
    "  Cache-Control: public, max-age=31536000, immutable",
    "/data/version.json",
    "  Cache-Control: no-cache",
    "/sw.js",
    "  Cache-Control: no-cache",
    "/m/*",
    "  Cache-Control: public, max-age=31536000, immutable",
    "/icons/*",
    "  Cache-Control: public, max-age=604800",
    "",
  ].join("\n"),
)
console.log(`after-build: ${pages.length} pages${site ? ", sitemap" : " (no SITE_URL: no sitemap)"}`)
