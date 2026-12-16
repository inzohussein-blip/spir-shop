import { createContext } from "preact"
import { useContext } from "preact/hooks"
import type { Catalog, Product } from "./types"

/**
 * The catalog is a static file (`/data/catalog.json?v=<version>`): free to serve
 * and kept by the service worker. The app asks `/data/version.json` at most once
 * every CHECK_EVERY, and loads the catalog again only when its version changed.
 */

declare const __CATALOG_VERSION__: string
declare const __MEDIA_BASE__: string
declare const __STATIC_MEDIA__: string[]

const CHECK_EVERY = 30 * 60 * 1000
const KEY_VERSION = "spir.catalog.version"
const KEY_CHECKED = "spir.catalog.checked"

const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v)
    } catch {
      /* private mode: the build's version is used */
    }
  },
}

/** True until this device has asked for the published catalog version once. */
export const isFirstVisit = () => store.get(KEY_CHECKED) === null

/** Version to load now: the newest one seen, or the one this build shipped with. */
export const currentVersion = () => store.get(KEY_VERSION) ?? __CATALOG_VERSION__

export async function loadCatalog(version = currentVersion()): Promise<Catalog> {
  const res = await fetch(`/data/catalog.json?v=${version}`)
  if (!res.ok) throw new Error(`catalog ${res.status}`)
  return res.json()
}

/**
 * Checks for a newer catalog when the last check is old enough. Returns the new
 * version, or null. On a change the service worker drops its cached pages.
 */
export async function checkForUpdate(now = Date.now()): Promise<string | null> {
  const last = Number(store.get(KEY_CHECKED) ?? 0)
  if (now - last < CHECK_EVERY) return null
  store.set(KEY_CHECKED, String(now))
  try {
    const res = await fetch("/data/version.json", { cache: "no-store" })
    if (!res.ok) return null
    const { catalog } = (await res.json()) as { catalog: string }
    if (!catalog || catalog === currentVersion()) return null
    store.set(KEY_VERSION, catalog)
    navigator.serviceWorker?.controller?.postMessage({ type: "catalog-changed", version: catalog })
    return catalog
  } catch {
    return null
  }
}

const shipped = new Set(__STATIC_MEDIA__)

/** URL of a sized image: shipped with the site when it existed at build time (free), else R2. */
export const media = (key: string, width: number) => `${shipped.has(key) ? "/m" : __MEDIA_BASE__}/${key}-${width}.webp`

export const CatalogContext = createContext<Catalog | null>(null)

export function useCatalog(): Catalog {
  const c = useContext(CatalogContext)
  if (!c) throw new Error("catalog not loaded")
  return c
}

export const productByHandle = (c: Catalog, handle: string): Product | undefined => c.products.find((p) => p.handle === handle)
