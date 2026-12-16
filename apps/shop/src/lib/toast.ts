import { useEffect, useState } from "preact/hooks"

/** One short message at the bottom of the screen ("أُضيف للسلة"), with an optional link. */

export type Toast = { id: number; text: string; href?: string; action?: string }

let current: Toast | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<(t: Toast | null) => void>()

function emit(t: Toast | null) {
  current = t
  listeners.forEach((l) => l(t))
}

export function showToast(text: string, link?: { href: string; label: string }) {
  clearTimeout(timer)
  emit({ id: Date.now(), text, href: link?.href, action: link?.label })
  timer = setTimeout(() => emit(null), 3200)
}

export const hideToast = () => emit(null)

export function useToast(): Toast | null {
  const [t, setT] = useState<Toast | null>(current)
  useEffect(() => {
    listeners.add(setT)
    return () => void listeners.delete(setT)
  }, [])
  return t
}
