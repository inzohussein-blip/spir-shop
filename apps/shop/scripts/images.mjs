// Turns the source photos in data/images/*.jpg into sized WebP files for R2.
// Products: 400 and 800 px wide. Banners (names starting with "banner"): 800 and 1600.
// Output: build/media/<name>-<width>.webp. Files already built are skipped.
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs"
import sharp from "sharp"

const src = new URL("../data/images/", import.meta.url)
const out = new URL("../build/media/", import.meta.url)
mkdirSync(out, { recursive: true })

let made = 0
let kept = 0
for (const file of readdirSync(src).filter((f) => f.endsWith(".jpg")).sort()) {
  const name = file.slice(0, -4)
  const input = new URL(file, src)
  const widths = name.startsWith("banner") ? [800, 1600] : [400, 800]
  for (const w of widths) {
    const target = new URL(`${name}-${w}.webp`, out)
    if (existsSync(target) && statSync(target).mtimeMs >= statSync(input).mtimeMs) {
      kept++
      continue
    }
    await sharp(input.pathname).resize({ width: w, withoutEnlargement: false }).webp({ quality: 78, effort: 5 }).toFile(target.pathname)
    made++
  }
}
console.log(`images: ${made} made, ${kept} up to date -> build/media`)
