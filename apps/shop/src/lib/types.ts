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

export type Catalog = {
  version: string
  settings: Settings
  categories: Category[]
  brands: Brand[]
  banners: Banner[]
  products: Product[]
  /** best-selling product handles of the last 30 days, worked out from orders at publish time */
  bestSellers?: string[]
}

export type CartLine = { handle: string; variant: string; qty: number }
