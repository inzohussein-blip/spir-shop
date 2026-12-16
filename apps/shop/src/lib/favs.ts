import { useEffect, useState } from "preact/hooks"

/** Favourite products (the heart), kept on this device only: no account or request needed. */

const KEY = "spir.favs"
const listeners = new Set<(f: string[]) => void>()

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []
  } catch {
    return []
  }
}

export function toggleFav(handle: string): boolean {
  const f = read()
  const on = !f.includes(handle)
  const next = on ? [handle, ...f].slice(0, 200) : f.filter((h) => h !== handle)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* storage blocked: the heart still flips for this visit */
  }
  listeners.forEach((l) => l(next))
  return on
}

export function useFavs(): string[] {
  const [f, setF] = useState<string[]>([])
  useEffect(() => {
    setF(read())
    listeners.add(setF)
    const onStorage = (e: StorageEvent) => e.key === KEY && setF(read())
    window.addEventListener("storage", onStorage)
    return () => {
      listeners.delete(setF)
      window.removeEventListener("storage", onStorage)
    }
  }, [])
  return f
}
