import { useEffect, useState } from "preact/hooks"
import { Img } from "../components/ui"
import { api, type Me } from "../lib/api"
import type { Banner, Brand, Category } from "../lib/types"
import type { AdminCatalog } from "./Admin"
import { uploadPhoto } from "./images"
import { ContactEditor, PagesEditor } from "./InfoEditor"
import { LookEditor } from "./Look"

const SECTIONS = [
  ["look", "شكل المتجر"],
  ["info", "معلومات التواصل"],
  ["pages", "الصفحات والسياسات"],
  ["delivery", "التوصيل والعروض"],
  ["banners", "البانرات"],
  ["categories", "الأقسام"],
  ["brands", "الماركات"],
  ["staff", "فريق الإدارة"],
] as const

/** Store settings, one section at a time (#store/<section>). Each box saves on its own. */
export function StoreView({ catalog, me, section, onSaved }: { catalog: AdminCatalog; me: Me; section?: string; onSaved: () => void }) {
  const on = SECTIONS.some(([id]) => id === section) ? section : "look"
  return (
    <section class="store">
      <nav class="chips scroll" aria-label="أقسام الإعدادات">
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#store/${id}`} class={on === id ? "chip on" : "chip"}>
            {label}
          </a>
        ))}
      </nav>
      {on === "look" ? <LookEditor catalog={catalog} onSaved={onSaved} /> : null}
      {on === "info" ? <ContactEditor catalog={catalog} onSaved={onSaved} /> : null}
      {on === "pages" ? <PagesEditor catalog={catalog} onSaved={onSaved} /> : null}
      {on === "delivery" ? <Delivery catalog={catalog} onSaved={onSaved} /> : null}
      {on === "banners" ? <Banners catalog={catalog} onSaved={onSaved} /> : null}
      {on === "categories" ? (
        <ListEditor<Category>
          title="الأقسام"
          items={catalog.categories}
          keyName="slug"
          fields={[
            ["title", "الاسم"],
            ["slug", "الرابط (إنكليزي)"],
          ]}
          blank={{ slug: "", title: "" }}
          save={(categories) => api("/api/admin/store", { method: "PUT", body: { categories } })}
          onSaved={onSaved}
        />
      ) : null}
      {on === "brands" ? (
        <ListEditor<Brand>
          title="الماركات"
          items={catalog.brands}
          keyName="handle"
          fields={[
            ["title", "الاسم"],
            ["handle", "الرابط (إنكليزي)"],
            ["origin", "البلد"],
          ]}
          blank={{ handle: "", title: "", origin: "" }}
          save={(brands) => api("/api/admin/store", { method: "PUT", body: { brands } })}
          onSaved={onSaved}
        />
      ) : null}
      {on === "staff" ? <Staff me={me} /> : null}
    </section>
  )
}

function Box({ title, children, onSave, busy, msg }: { title: string; children: preact.ComponentChildren; onSave?: () => void; busy?: boolean; msg?: string }) {
  return (
    <fieldset>
      <legend>{title}</legend>
      {children}
      {msg ? <p class={msg.endsWith("✓") ? "muted" : "error"}>{msg}</p> : null}
      {onSave ? (
        <button type="button" class="btn" disabled={busy} onClick={onSave}>
          {busy ? "جاري الحفظ…" : "حفظ"}
        </button>
      ) : null}
    </fieldset>
  )
}

function useSaver(onSaved: () => void) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setMsg("")
    try {
      await fn()
      setMsg("انحفظ ✓")
      onSaved()
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, msg, run }
}

/** A time as the value of <input type="datetime-local"> on this device. */
const localInput = (ms?: number) => {
  if (!ms) return ""
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000)
  return d.toISOString().slice(0, 16)
}

function Delivery({ catalog, onSaved }: { catalog: AdminCatalog; onSaved: () => void }) {
  const s = catalog.settings
  const [v, setV] = useState({
    baghdad: String(s.delivery.baghdad),
    other: String(s.delivery.other),
    free: String(s.freeDeliveryOver),
    daysBaghdad: s.deliveryDays?.baghdad ?? "",
    daysOther: s.deliveryDays?.other ?? "",
    ends: localInput(s.saleEndsAt),
  })
  const { busy, msg, run } = useSaver(onSaved)
  const f = (k: keyof typeof v, label: string, placeholder?: string) => (
    <label class="field">
      {label}
      <input class="input" inputMode="numeric" dir="ltr" value={v[k]} placeholder={placeholder} onInput={(e) => setV({ ...v, [k]: (e.target as HTMLInputElement).value })} />
    </label>
  )
  const save = () => {
    const settings = {
      delivery: { baghdad: Number(v.baghdad), other: Number(v.other) },
      freeDeliveryOver: Number(v.free),
      ...(v.daysBaghdad.trim() || v.daysOther.trim() ? { deliveryDays: { baghdad: v.daysBaghdad.trim(), other: v.daysOther.trim() } } : {}),
      ...(v.ends ? { saleEndsAt: new Date(v.ends).getTime() } : {}),
    }
    return run(() => api("/api/admin/store", { method: "PUT", body: { settings } }))
  }
  return (
    <Box title="التوصيل والعروض" busy={busy} msg={msg} onSave={save}>
      <p class="muted small">سعر التوصيل (دينار)</p>
      <div class="row3">
        {f("baghdad", "بغداد")}
        {f("other", "باقي المحافظات")}
        {f("free", "مجاني فوق")}
      </div>
      <p class="muted small">مدة التوصيل بالأيام، تظهر بصفحة المنتج (اتركها فارغة حتى تختفي)</p>
      <div class="row2">
        {f("daysBaghdad", "بغداد", "1-2")}
        {f("daysOther", "باقي المحافظات", "2-4")}
      </div>
      <label class="field">
        نهاية العروض: يظهر عدّاد تنازلي بالصفحة الرئيسية لحد هذا الوقت (اتركه فارغ حتى يختفي)
        <span class="row-end">
          <input class="input" type="datetime-local" value={v.ends} onInput={(e) => setV({ ...v, ends: (e.target as HTMLInputElement).value })} />
          <button type="button" class="btn ghost" onClick={() => setV({ ...v, ends: "" })}>
            بدون عدّاد
          </button>
        </span>
      </label>
    </Box>
  )
}

function Banners({ catalog, onSaved }: { catalog: AdminCatalog; onSaved: () => void }) {
  const [list, setList] = useState<Banner[]>(catalog.banners)
  const [uploading, setUploading] = useState(false)
  const { busy, msg, run } = useSaver(onSaved)
  const edit = (i: number, k: keyof Banner, val: string) => setList(list.map((b, j) => (j === i ? { ...b, [k]: val } : b)))
  const add = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    try {
      const image = await uploadPhoto(file, "banner", true)
      setList([...list, { image, title: "", subtitle: "", link: "/offers" }])
    } catch (e) {
      alert((e as Error).message)
    } finally {
      setUploading(false)
    }
  }
  return (
    <Box title="البانرات (الصفحة الرئيسية)" busy={busy} msg={msg} onSave={() => run(() => api("/api/admin/store", { method: "PUT", body: { banners: list } }))}>
      {list.map((b, i) => (
        <div key={b.image} class="banner-edit">
          <Img id={b.image} alt="" wide />
          <input class="input" placeholder="العنوان" value={b.title} onInput={(e) => edit(i, "title", (e.target as HTMLInputElement).value)} />
          <input class="input" placeholder="سطر ثاني" value={b.subtitle} onInput={(e) => edit(i, "subtitle", (e.target as HTMLInputElement).value)} />
          <input class="input" placeholder="/offers" dir="ltr" value={b.link} onInput={(e) => edit(i, "link", (e.target as HTMLInputElement).value)} />
          <button type="button" class="link" onClick={() => setList(list.filter((_, j) => j !== i))}>
            حذف البانر
          </button>
        </div>
      ))}
      <label class="btn ghost">
        {uploading ? "جاري الرفع…" : "+ بانر (صورة عريضة)"}
        <input type="file" accept="image/*" hidden onChange={(e) => add((e.target as HTMLInputElement).files?.[0])} />
      </label>
    </Box>
  )
}

function ListEditor<T extends Record<string, string>>({
  title,
  items,
  keyName,
  fields,
  blank,
  save,
  onSaved,
}: {
  title: string
  items: T[]
  keyName: keyof T
  fields: [keyof T, string][]
  blank: T
  save: (items: T[]) => Promise<unknown>
  onSaved: () => void
}) {
  const [list, setList] = useState<T[]>(items)
  const known = new Set(items.map((x) => x[keyName]))
  const { busy, msg, run } = useSaver(onSaved)
  return (
    <Box title={title} busy={busy} msg={msg} onSave={() => run(() => save(list))}>
      {list.map((item, i) => (
        <div key={i} class="list-row">
          {fields.map(([k, label]) => (
            <input
              key={String(k)}
              class="input"
              placeholder={label}
              aria-label={label}
              dir={k === keyName ? "ltr" : undefined}
              disabled={k === keyName && known.has(item[keyName])}
              value={item[k]}
              onInput={(e) => setList(list.map((x, j) => (j === i ? { ...x, [k]: (e.target as HTMLInputElement).value } : x)))}
            />
          ))}
          <button type="button" class="link" onClick={() => setList(list.filter((_, j) => j !== i))}>
            حذف
          </button>
        </div>
      ))}
      <button type="button" class="btn ghost" onClick={() => setList([...list, { ...blank }])}>
        + إضافة
      </button>
    </Box>
  )
}

type StaffMember = { id: number; name: string; phone: string; role: string }

function Staff({ me }: { me: Me }) {
  const [list, setList] = useState<StaffMember[]>([])
  const [phone, setPhone] = useState("")
  const [msg, setMsg] = useState("")
  const load = () => api<{ staff: StaffMember[] }>("/api/admin/staff").then((r) => setList(r.staff))
  useEffect(() => {
    load().catch(() => {})
  }, [])
  const owner = me.role === "owner"
  return (
    <Box title="فريق الإدارة" msg={msg}>
      <ul class="staff">
        {list.map((s) => (
          <li key={s.id}>
            <span>{s.name}</span>
            <span dir="ltr" class="muted">
              {s.phone}
            </span>
            <span class="tag">{s.role === "owner" ? "المالك" : "مدير"}</span>
            {owner && s.role === "admin" ? (
              <button type="button" class="link" onClick={() => api(`/api/admin/staff/${s.id}`, { method: "DELETE" }).then(load).catch((e) => setMsg(e.message))}>
                إزالة
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {owner ? (
        <div class="admin-search">
          <input class="input" placeholder="رقم حساب موجود بالمتجر" dir="ltr" value={phone} onInput={(e) => setPhone((e.target as HTMLInputElement).value)} />
          <button
            type="button"
            class="btn ghost"
            onClick={() =>
              api("/api/admin/staff", { body: { phone } })
                .then(() => {
                  setPhone("")
                  setMsg("انضاف ✓")
                  return load()
                })
                .catch((e) => setMsg(e.message))
            }
          >
            إضافة مدير
          </button>
        </div>
      ) : null}
    </Box>
  )
}
