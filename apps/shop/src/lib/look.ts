import type { Catalog, HomeBlock, Look } from "./types"

/**
 * The store's look: name, colours, icons, corners, buttons, default light/dark and
 * the order of the home page. Set in the admin panel (شكل المتجر), published inside
 * the catalog, and turned into CSS variables here. Every store built from this code
 * has its own.
 */

export const HOME_BLOCKS: { id: HomeBlock; label: string }[] = [
  { id: "banners", label: "البانرات" },
  { id: "countdown", label: "عدّاد العروض" },
  { id: "categories", label: "دوائر الأقسام" },
  { id: "offers", label: "عروض الأسبوع" },
  { id: "best", label: "الأكثر مبيعاً" },
  { id: "brands", label: "الماركات" },
  { id: "new", label: "وصل حديثاً" },
  { id: "all", label: "كل المنتجات" },
]

export const DEFAULT_LOOK: Look = {
  name: "SPIR",
  nameAr: "سبير",
  tagline: "مستحضرات تجميل أصلية، توصيل لكل محافظات العراق والدفع عند الاستلام.",
  accent: "#e8336d",
  accent2: "#ff8a5c",
  buttons: "dark",
  radius: "soft",
  icons: "regular",
  indicator: "pill",
  mode: "light",
  tints: true,
  home: HOME_BLOCKS.map((b) => ({ id: b.id, on: true })),
}

/** Ready-made colour pairs for the admin panel. */
export const PALETTES: { name: string; accent: string; accent2: string }[] = [
  { name: "وردي", accent: "#e8336d", accent2: "#ff8a5c" },
  { name: "بنفسجي", accent: "#7c4dff", accent2: "#e040fb" },
  { name: "ذهبي", accent: "#b07d12", accent2: "#e8b44a" },
  { name: "أخضر", accent: "#1f8a5b", accent2: "#7bc96f" },
  { name: "أزرق", accent: "#2563eb", accent2: "#06b6d4" },
  { name: "عنابي", accent: "#9b1c3c", accent2: "#e2556f" },
  { name: "أسود", accent: "#17151a", accent2: "#6c6670" },
]

/** The catalog's look with anything missing filled from the defaults (older catalogs have none). */
export function lookOf(c: Pick<Catalog, "look">): Look {
  const l = { ...DEFAULT_LOOK, ...(c.look ?? {}) }
  // keep every home block once, new ones (added in later versions) at the end, switched on
  const seen = new Set(l.home.map((h) => h.id))
  l.home = [...l.home.filter((h) => HOME_BLOCKS.some((b) => b.id === h.id)), ...HOME_BLOCKS.filter((b) => !seen.has(b.id)).map((b) => ({ id: b.id, on: true }))]
  return l
}

/* ---------- colour arithmetic ---------- */

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const hex = (c: number[]) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")
/** `a` moved toward `b` by `t` (0..1). */
export const mix = (a: string, b: string, t: number) => {
  const x = rgb(a)
  const y = rgb(b)
  return hex(x.map((v, i) => v + (y[i] - v) * t))
}
const luminance = (c: string) => {
  const [r, g, b] = rgb(c).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** White or near-black, whichever reads better on `bg`. */
export const textOn = (bg: string) => (luminance(bg) > 0.4 ? "#17151a" : "#ffffff")

const RADIUS = { sharp: ["4px", "6px", "6px"], soft: ["12px", "999px", "9px"], round: ["20px", "999px", "999px"] } as const
const ICON_W = { thin: "1.3", regular: "1.7", bold: "2.3" } as const

/** CSS variables for the look, for light or dark. Shades of the main colour are worked out here. */
export function lookVars(l: Look, dark: boolean): Record<string, string> {
  const bg = dark ? "#141215" : "#ffffff"
  const ink = dark ? "#f2edf1" : "#17151a"
  // a very dark main colour (black) would vanish at night: lift it
  const accent = dark && luminance(l.accent) < 0.05 ? mix(l.accent, "#ffffff", 0.75) : dark ? mix(l.accent, "#ffffff", 0.18) : l.accent
  const accent2 = dark ? mix(l.accent2, "#ffffff", 0.18) : l.accent2
  const [radius, btn, chip] = RADIUS[l.radius]
  const btnBg = l.buttons === "accent" ? accent : l.buttons === "gradient" ? `linear-gradient(135deg, ${accent}, ${accent2})` : ink
  const btnInk = l.buttons === "dark" ? (dark ? "#17151a" : "#ffffff") : textOn(accent)
  return {
    "--accent": accent,
    "--accent2": accent2,
    "--on-accent": textOn(accent),
    "--accent-soft": mix(accent, bg, dark ? 0.78 : 0.88),
    "--accent-ink": dark ? mix(accent, "#ffffff", 0.45) : mix(accent, "#000000", 0.4),
    "--btn-bg": btnBg,
    "--btn-ink": btnInk,
    "--btn-line": l.buttons === "dark" ? ink : "transparent",
    "--radius": radius,
    "--btn-radius": btn,
    "--chip-radius": chip,
    "--icon-w": ICON_W[l.icons],
  }
}

const block = (v: Record<string, string>) => Object.entries(v).map(([k, x]) => `${k}:${x}`).join(";")

/** How the open tab of the bottom bar is marked; "pill" is the stylesheet's own. */
const INDICATOR = {
  pill: "",
  filled: ".bottom-nav a.on .tab-icon{background:none}.bottom-nav a.on .tab-icon svg *{fill:currentColor}",
  line: ".bottom-nav a.on .tab-icon{background:none}.bottom-nav a.on{box-shadow:inset 0 2px 0 var(--accent)}",
}

/** The look as a stylesheet: light by default, dark when the visitor (or the store's default) asks. */
export function lookCss(l: Look): string {
  const light = block(lookVars(l, false))
  const dark = block(lookVars(l, true))
  const plain = l.tints ? "" : `:root{${[0, 1, 2, 3, 4, 5].map((i) => `--tint-${i}:var(--soft)`).join(";")}}`
  return `:root{${light}}:root[data-theme=dark]{${dark}}@media (prefers-color-scheme:dark){:root[data-theme=auto]{${dark}}}${plain}${INDICATOR[l.indicator]}`
}
