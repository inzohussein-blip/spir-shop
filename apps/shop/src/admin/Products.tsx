import { useState } from "preact/hooks"
import { Img } from "../components/ui"
import { api } from "../lib/api"
import { iqd, normalizeAr } from "../lib/format"
import type { AdminCatalog, AdminProduct } from "./Admin"
import { uploadPhoto } from "./images"

export function ProductsView({ catalog }: { catalog: AdminCatalog }) {
  const [q, setQ] = useState("")
  const [cat, setCat] = useState("")
  const words = normalizeAr(q).split(/\s+/).filter(Boolean)
  const list = catalog.products.filter((p) => (!cat || p.category === cat) && words.every((w) => normalizeAr(`${p.title} ${p.handle}`).includes(w)))
  return (
    <section>
      <div class="admin-search">
        <input class="input" placeholder="بحث بالمنتجات" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
        <a class="btn" href="#product/" data-testid="new-product">
          + منتج
        </a>
      </div>
      <div class="chips">
        <button class={!cat ? "chip on" : "chip"} onClick={() => setCat("")}>
          {`الكل (${catalog.products.length})`}
        </button>
        {catalog.categories.map((c) => (
          <button key={c.slug} class={cat === c.slug ? "chip on" : "chip"} onClick={() => setCat(c.slug)}>
            {c.title}
          </button>
        ))}
      </div>
      <ul class="plist">
        {list.map((p) => (
          <li key={p.handle}>
            <a href={`#product/${encodeURIComponent(p.handle)}`} data-testid={`edit-${p.handle}`}>
              <Img id={p.images[0]} alt="" class="thumb" />
              <span class="plist-title">
                {p.title}
                {p.status === "draft" ? <span class="tag">مخفي</span> : null}
                {p.sale ? <span class="tag sale">خصم</span> : null}
              </span>
              <span class="muted small">{iqd(p.sale ?? p.variants[0].price)}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

type Draft = {
  handle: string
  title: string
  description: string
  category: string
  brand: string
  variants: { title: string; price: string; color: string }[]
  sale: string
  images: string[]
  isNew: boolean
  status: "active" | "draft"
  sort: number
  shades: boolean
  usage: string
  rating: string
  reviews: string
}

const toDraft = (p: AdminProduct | undefined, c: AdminCatalog): Draft =>
  p
    ? {
        handle: p.handle,
        title: p.title,
        description: p.description,
        category: p.category,
        brand: p.brand ?? "",
        variants: p.variants.map((v) => ({ title: v.title, price: String(v.price), color: p.swatches?.[v.title] ?? "#d9a48f" })),
        sale: p.sale ? String(p.sale) : "",
        images: [...p.images],
        isNew: !!p.new,
        status: p.status,
        sort: p.sort,
        shades: !!p.swatches,
        usage: p.usage ?? "",
        rating: p.rating ? String(p.rating) : "",
        reviews: p.reviews ? String(p.reviews) : "",
      }
    : {
        handle: "",
        title: "",
        description: "",
        category: c.categories[0]?.slug ?? "",
        brand: "",
        variants: [{ title: "قياسي", price: "", color: "#d9a48f" }],
        sale: "",
        images: [],
        isNew: true,
        status: "active",
        sort: c.products.length,
        shades: false,
        usage: "",
        rating: "",
        reviews: "",
      }

const num = (s: string) => Number(s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[^\d]/g, ""))

export function ProductEditor({ catalog, handle, onSaved }: { catalog: AdminCatalog; handle: string | null; onSaved: () => void }) {
  const existing = handle ? catalog.products.find((p) => p.handle === handle) : undefined
  const [d, setD] = useState<Draft>(() => toDraft(existing, catalog))
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(0)
  const isNew = !existing
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))
  const input = (k: "title" | "description" | "handle" | "sale") => (e: Event) => set(k, (e.target as HTMLInputElement).value)

  if (handle && !existing) return <p class="muted center pad">المنتج غير موجود.</p>

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return
    setError("")
    setUploading(files.length)
    try {
      for (const f of Array.from(files)) {
        const key = await uploadPhoto(f, d.handle || "product")
        setD((x) => ({ ...x, images: [...x.images, key] }))
        setUploading((n) => n - 1)
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setUploading(0)
    }
  }

  const move = (i: number, by: number) => {
    const imgs = [...d.images]
    const [x] = imgs.splice(i, 1)
    imgs.splice(Math.max(0, Math.min(imgs.length, i + by)), 0, x)
    set("images", imgs)
  }

  const save = async (e: Event) => {
    e.preventDefault()
    setBusy(true)
    setError("")
    const body = {
      title: d.title,
      description: d.description,
      category: d.category,
      brand: d.brand || null,
      variants: d.variants.map((v) => ({ title: v.title.trim(), price: num(v.price) })),
      sale: d.sale ? num(d.sale) : null,
      swatches: d.shades ? Object.fromEntries(d.variants.map((v) => [v.title.trim(), v.color])) : undefined,
      images: d.images,
      new: d.isNew,
      status: d.status,
      sort: d.sort,
      usage: d.usage,
      rating: d.rating.trim() ? Number(d.rating.trim().replace(/[٠-٩]/g, (x) => String("٠١٢٣٤٥٦٧٨٩".indexOf(x))).replace("٫", ".").replace(",", ".")) : null,
      reviews: d.reviews.trim() ? num(d.reviews) : null,
    }
    try {
      await api(`/api/admin/products/${encodeURIComponent(d.handle.trim().toLowerCase())}`, { method: "PUT", body })
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!confirm(`حذف "${d.title}" نهائياً؟ (للإخفاء المؤقت اختر "مخفي")`)) return
    await api(`/api/admin/products/${encodeURIComponent(d.handle)}`, { method: "DELETE" }).catch((e) => setError(e.message))
    onSaved()
  }

  return (
    <form class="editor" onSubmit={save} noValidate>
      <div class="editor-head">
        <a href="#products" class="muted">
          → المنتجات
        </a>
        <h1>{isNew ? "منتج جديد" : d.title}</h1>
      </div>

      <fieldset>
        <legend>الصور</legend>
        <div class="photos">
          {d.images.map((img, i) => (
            <div key={img} class="photo">
              <Img id={img} alt="" />
              <div class="photo-tools">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="قدّم">
                  →
                </button>
                <button type="button" onClick={() => set("images", d.images.filter((x) => x !== img))} aria-label="احذف">
                  ×
                </button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === d.images.length - 1} aria-label="أخّر">
                  ←
                </button>
              </div>
              {i === 0 ? <span class="tag main">الرئيسية</span> : null}
            </div>
          ))}
          <label class="photo add">
            {uploading ? `جاري الرفع (${uploading})…` : "+ صورة"}
            <input type="file" accept="image/*" multiple hidden onChange={(e) => addPhotos((e.target as HTMLInputElement).files)} data-testid="photo-input" />
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend>المعلومات</legend>
        <label class="field">
          الاسم
          <input class="input" value={d.title} onInput={input("title")} name="title" />
        </label>
        <label class="field">
          الرابط (إنكليزي، يظهر بعنوان الصفحة)
          <input class="input" value={d.handle} onInput={input("handle")} dir="ltr" disabled={!isNew} placeholder="rose-lip-balm" name="handle" />
        </label>
        <label class="field">
          الوصف
          <textarea class="input" rows={4} value={d.description} onInput={input("description")} name="description" />
        </label>
        <label class="field">
          طريقة الاستعمال (اختياري)
          <textarea class="input" rows={3} value={d.usage} onInput={(e) => set("usage", (e.target as HTMLTextAreaElement).value)} name="usage" />
        </label>
        <div class="row2">
          <label class="field">
            التقييم من 5 (اختياري)
            <input class="input" value={d.rating} onInput={(e) => set("rating", (e.target as HTMLInputElement).value)} inputMode="decimal" dir="ltr" placeholder="4.6" name="rating" />
          </label>
          <label class="field">
            عدد التقييمات
            <input class="input" value={d.reviews} onInput={(e) => set("reviews", (e.target as HTMLInputElement).value)} inputMode="numeric" dir="ltr" placeholder="32" name="reviews" />
          </label>
        </div>
        <p class="muted small">اكتب التقييم فقط إذا عندك تقييمات حقيقية من الزبائن. يظهر بالنجوم على البطاقة وصفحة المنتج.</p>
        <div class="row2">
          <label class="field">
            القسم
            <select class="input" value={d.category} onChange={(e) => set("category", (e.target as HTMLSelectElement).value)}>
              {catalog.categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label class="field">
            الماركة
            <select class="input" value={d.brand} onChange={(e) => set("brand", (e.target as HTMLSelectElement).value)}>
              <option value="">بدون</option>
              {catalog.brands.map((b) => (
                <option key={b.handle} value={b.handle}>
                  {b.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend>الأسعار والأنواع</legend>
        <label class="check">
          <input type="checkbox" checked={d.shades} onChange={(e) => set("shades", (e.target as HTMLInputElement).checked)} />
          الأنواع درجات لون (تظهر دوائر ملوّنة)
        </label>
        {d.variants.map((v, i) => (
          <div key={i} class="variant">
            {d.shades ? <input type="color" value={v.color} onInput={(e) => set("variants", d.variants.map((x, j) => (j === i ? { ...x, color: (e.target as HTMLInputElement).value } : x)))} aria-label="اللون" /> : null}
            <input class="input" placeholder={d.shades ? "اسم الدرجة" : "الحجم أو النوع"} value={v.title} onInput={(e) => set("variants", d.variants.map((x, j) => (j === i ? { ...x, title: (e.target as HTMLInputElement).value } : x)))} />
            <input class="input price-in" placeholder="السعر" inputMode="numeric" dir="ltr" value={v.price} onInput={(e) => set("variants", d.variants.map((x, j) => (j === i ? { ...x, price: (e.target as HTMLInputElement).value } : x)))} data-testid={`price-${i}`} />
            {d.variants.length > 1 ? (
              <button type="button" class="link" onClick={() => set("variants", d.variants.filter((_, j) => j !== i))}>
                حذف
              </button>
            ) : null}
          </div>
        ))}
        <button type="button" class="btn ghost" onClick={() => set("variants", [...d.variants, { title: "", price: d.variants.at(-1)?.price ?? "", color: "#d9a48f" }])}>
          + نوع
        </button>
        <label class="field">
          سعر الخصم للنوع الأول (فارغ = بدون خصم)
          <input class="input" inputMode="numeric" dir="ltr" value={d.sale} onInput={input("sale")} />
        </label>
      </fieldset>

      <fieldset>
        <legend>الظهور</legend>
        <label class="check">
          <input type="checkbox" checked={d.status === "active"} onChange={(e) => set("status", (e.target as HTMLInputElement).checked ? "active" : "draft")} />
          ظاهر بالمتجر
        </label>
        <label class="check">
          <input type="checkbox" checked={d.isNew} onChange={(e) => set("isNew", (e.target as HTMLInputElement).checked)} />
          يظهر بـ "وصل حديثاً"
        </label>
      </fieldset>

      {error ? (
        <p class="error" role="alert">
          {error}
        </p>
      ) : null}
      <div class="editor-actions">
        <button class="btn" disabled={busy || uploading > 0} data-testid="save-product">
          {busy ? "جاري الحفظ…" : "حفظ"}
        </button>
        {!isNew ? (
          <button type="button" class="btn ghost" onClick={remove}>
            حذف المنتج
          </button>
        ) : null}
      </div>
      <p class="muted small">الحفظ ما يغيّر المتجر مباشرة. بعد ما تخلص اضغط "انشر التغييرات" فوق.</p>
    </form>
  )
}
