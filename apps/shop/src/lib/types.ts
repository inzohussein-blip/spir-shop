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
}

export type Category = { slug: string; title: string }
export type Brand = { handle: string; title: string; origin: string }
export type Banner = { image: string; title: string; subtitle: string; link: string }

export type Settings = {
  /** delivery fee in IQD: Baghdad and the other provinces */
  delivery: { baghdad: number; other: number }
  /** order subtotal from which delivery is free */
  freeDeliveryOver: number
}

export type Catalog = {
  version: string
  settings: Settings
  categories: Category[]
  brands: Brand[]
  banners: Banner[]
  products: Product[]
}

export type CartLine = { handle: string; variant: string; qty: number }
