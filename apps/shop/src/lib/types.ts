/** The catalog the whole app runs on: one static JSON file, rebuilt when the store changes. */

export type Variant = { title: string; price: number }

export type Product = {
  handle: string
  title: string
  description: string
  /** category slug */
  category: string
  /** brand handle */
  brand: string | null
  variants: Variant[]
  /** shade name -> colour, for products sold in shades */
  swatches?: Record<string, string>
  /** sale price of the first variant; the others get the same percentage off */
  sale?: number
  /** image keys on the media store (R2), first one is the main photo */
  images: string[]
  /** shown in "وصل حديثاً" */
  new?: boolean
  /** "طريقة الاستعمال" on the product page */
  usage?: string
  /** average rating 1..5 and how many reviews it comes from, entered in the admin panel */
  rating?: number
  reviews?: number
}

export type Category = { slug: string; title: string }
export type Brand = { handle: string; title: string; origin: string }
export type Banner = { image: string; title: string; subtitle: string; link: string }

export type Settings = {
  /** delivery fee in IQD: Baghdad and the other provinces */
  delivery: { baghdad: number; other: number }
  /** order subtotal from which delivery is free */
  freeDeliveryOver: number
  /** delivery time shown on the product page, e.g. "1-2" days */
  deliveryDays?: { baghdad: string; other: string }
  /** when the current offers end (ms since 1970): the home page shows a countdown */
  saleEndsAt?: number
}

export type HomeBlock = "banners" | "countdown" | "categories" | "offers" | "best" | "brands" | "new" | "all"

/** How the store looks: set in the admin panel (شكل المتجر). See src/lib/look.ts. */
export type Look = {
  /** the logo text, e.g. "SPIR" */
  name: string
  /** the name in Arabic, used in page titles */
  nameAr: string
  /** one line about the store: footer and search results */
  tagline: string
  /** main colour and the second colour of its gradient, "#rrggbb" */
  accent: string
  accent2: string
  /** main buttons: dark, the main colour, or a gradient of the two colours */
  buttons: "dark" | "accent" | "gradient"
  radius: "sharp" | "soft" | "round"
  /** line thickness of the icons */
  icons: "thin" | "regular" | "bold"
  /** how the open tab of the bottom bar is marked */
  indicator: "pill" | "filled" | "line"
  /** light or dark for visitors who did not choose in حسابي */
  mode: "light" | "dark" | "auto"
  /** a soft colour per category behind product photos */
  tints: boolean
  /** home page sections, in order */
  home: { id: HomeBlock; on: boolean }[]
}

/** The store's own pages (footer links). Texts left empty use the starting texts in src/lib/info-texts.ts. */
export type PageId = "about" | "contact" | "shipping" | "returns" | "faq" | "privacy" | "terms"

/** How to reach the store, and its page texts: set in the admin panel (معلومات المتجر). */
export type Info = {
  /** phone number for calls, e.g. 07701234567 */
  phone: string
  /** WhatsApp number, e.g. 07701234567 */
  whatsapp: string
  email: string
  /** usernames or full links */
  instagram: string
  facebook: string
  tiktok: string
  telegram: string
  /** city or address shown on the contact page */
  address: string
  /** working hours, e.g. "كل يوم من 10 الصبح لـ 10 بالليل" */
  hours: string
  /** page texts written in the admin panel; missing ones use the starting texts */
  pages: Partial<Record<PageId, string>>
}

export type Catalog = {
  version: string
  settings: Settings
  categories: Category[]
  brands: Brand[]
  banners: Banner[]
  products: Product[]
  /** best-selling product handles of the last 30 days, worked out from orders at publish time */
  bestSellers?: string[]
  look?: Look
  info?: Info
}

export type CartLine = { handle: string; variant: string; qty: number }
