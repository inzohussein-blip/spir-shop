// Runs after `vite build`: 404 page, robots.txt (known bots only), sitemap.xml, llms.txt, _headers.
import { createHash } from "node:crypto"
import { cpSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"

const dist = new URL("../dist/", import.meta.url)
const catalog = JSON.parse(readFileSync(new URL("data/catalog.json", dist), "utf8"))
const site = (process.env.SITE_URL ?? "").replace(/\/$/, "")
const write = (name, text) => writeFileSync(new URL(name, dist), text)

// A new service worker per build: it drops pages cached by the previous one.
const swPath = new URL("sw.js", dist)
const build = createHash("sha256").update(readFileSync(new URL("index.html", dist))).update(catalog.version).digest("hex").slice(0, 10)
writeFileSync(swPath, readFileSync(swPath, "utf8").replace("__BUILD__", build))

// Built photos ship as static files under /m (see vite.config.ts): no Worker request per photo.
const media = new URL("../build/media/", import.meta.url)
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

const pages = ["/", "/offers", "/new", ...catalog.categories.map((c) => `/c/${c.slug}`), ...catalog.brands.map((b) => `/b/${b.handle}`), ...catalog.products.map((p) => `/p/${p.handle}`)]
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
    "# SPIR (سبير)",
    "",
    "> متجر مستحضرات تجميل أصلية في العراق. توصيل لكل المحافظات والدفع عند الاستلام.",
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
