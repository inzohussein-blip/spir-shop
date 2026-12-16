import { useEffect, useState } from "preact/hooks"

/** The quick-add panel that slides up from the bottom: which product it shows, if any. */

let current: string | null = null
const listeners = new Set<(h: string | null) => void>()

function emit(h: string | null) {
  current = h
  listeners.forEach((l) => l(h))
}

export const openSheet = (handle: string) => emit(handle)
export const closeSheet = () => emit(null)

export function useSheet(): string | null {
  const [h, setH] = useState<string | null>(current)
  useEffect(() => {
    listeners.add(setH)
    return () => void listeners.delete(setH)
  }, [])
  return h
}
