import type { Look } from "./types"

/* ---------- the visitor's own choice: light, dark, or the phone's setting ---------- */

export type Mode = Look["mode"]

/** Must match the small script in index.html that applies the choice before the page shows. */
const KEY = "spir.theme"

export function savedMode(): Mode | null {
  try {
    const v = localStorage.getItem(KEY)
    return v === "light" || v === "dark" || v === "auto" ? v : null
  } catch {
    return null
  }
}

/** Puts the mode on <html>; `save` remembers it on this device (the choice in حسابي). */
export function applyMode(mode: Mode, save = false) {
  document.documentElement.dataset.theme = mode
  if (save) {
    try {
      localStorage.setItem(KEY, mode)
    } catch {
      /* private mode: applies for this visit */
    }
  }
  const dark = mode === "dark" || (mode === "auto" && matchMedia("(prefers-color-scheme: dark)").matches)
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#141215" : "#ffffff")
}
