import { api } from "../lib/api"

/**
 * Photos are resized on the admin's phone or computer: the Worker only stores the
 * finished WebP files on R2 (no image processing on Cloudflare, no extra service).
 * Product photos: 400 and 800 px wide. Banners: 800 and 1600.
 */

async function toWebp(file: File, width: number): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const w = Math.min(width, bmp.width * 2)
  const h = Math.round((bmp.height / bmp.width) * w)
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext("2d")!
  g.imageSmoothingQuality = "high"
  g.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/webp", 0.8))
  if (!blob || blob.type !== "image/webp") throw new Error("المتصفح ما يدعم WebP. استخدم Chrome.")
  return blob
}

const rand = () => Math.random().toString(36).slice(2, 7)

/** Uploads one photo in both sizes and returns its key (used as `images[]` in the catalog). */
export async function uploadPhoto(file: File, base: string, wide = false): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("اختر صورة")
  const key = `${base.replace(/[^a-z0-9-]/g, "").replace(/-+$/, "") || "img"}-${rand()}`
  for (const w of wide ? [800, 1600] : [400, 800]) {
    await api(`/api/admin/images/${key}-${w}.webp`, { method: "PUT", raw: await toWebp(file, w) })
  }
  return key
}
