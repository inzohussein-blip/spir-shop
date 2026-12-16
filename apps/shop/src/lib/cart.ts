import { useEffect, useState } from "preact/hooks"
import type { CartLine } from "./types"

/** The cart lives on the device (localStorage): adding or removing never calls the network. */

const KEY = "spir.cart"
const listeners = new Set<(c: CartLine[]) => void>()
const added = new Set<() => void>()

/** Called after every add: the cart icon uses it for its little jump. */
export function onCartAdd(fn: () => void) {
  added.add(fn)
  return () => void added.delete(fn)
}

function read(): CartLine[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

function write(c: CartLine[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(c))
  } catch {
    /* storage full or blocked: the cart still works for this visit */
  }
  listeners.forEach((l) => l(c))
}

export const cart = {
  get: read,
  add(handle: string, variant: string, qty = 1) {
    const c = read()
    const line = c.find((l) => l.handle === handle && l.variant === variant)
    if (line) line.qty = Math.min(line.qty + qty, 20)
    else c.push({ handle, variant, qty })
    write(c)
    added.forEach((f) => f())
  },
  setQty(handle: string, variant: string, qty: number) {
    write(read().flatMap((l) => (l.handle === handle && l.variant === variant ? (qty > 0 ? [{ ...l, qty: Math.min(qty, 20) }] : []) : [l])))
  },
  /** Drops lines whose product or variant left the catalog. */
  drop(gone: CartLine[]) {
    const key = (l: CartLine) => `${l.handle}|${l.variant}`
    const out = new Set(gone.map(key))
    write(read().filter((l) => !out.has(key(l))))
  },
  clear: () => write([]),
}

/** The cart, re-rendered on every change (this tab and other tabs). */
export function useCart(): CartLine[] {
  const [c, setC] = useState<CartLine[]>([])
  useEffect(() => {
    setC(read())
    listeners.add(setC)
    const onStorage = (e: StorageEvent) => e.key === KEY && setC(read())
    window.addEventListener("storage", onStorage)
    return () => {
      listeners.delete(setC)
      window.removeEventListener("storage", onStorage)
    }
  }, [])
  return c
}
