import { useState } from "preact/hooks"
import { api } from "../lib/api"
import { HOME_BLOCKS, lookOf, lookVars, mix, PALETTES } from "../lib/look"
import type { Look } from "../lib/types"
import type { AdminCatalog } from "./Admin"

type Choice<K extends keyof Look> = { value: Look[K]; label: string }[]

const BUTTONS: Choice<"buttons"> = [
  { value: "dark", label: "داكنة" },
  { value: "accent", label: "باللون الرئيسي" },
  { value: "gradient", label: "متدرجة" },
]
const RADIUS: Choice<"radius"> = [
  { value: "sharp", label: "حادة" },
  { value: "soft", label: "متوسطة" },
  { value: "round", label: "دائرية" },
]
const ICONS: Choice<"icons"> = [
  { value: "thin", label: "رفيعة" },
  { value: "regular", label: "عادية" },
  { value: "bold", label: "عريضة" },
]
const INDICATOR: Choice<"indicator"> = [
  { value: "pill", label: "خلفية دائرية" },
  { value: "filled", label: "أيقونة ممتلئة" },
  { value: "line", label: "خط فوقها" },
]
const MODE: Choice<"mode"> = [
  { value: "light", label: "نهاري" },
  { value: "dark", label: "ليلي" },
  { value: "auto", label: "حسب الهاتف" },
]

const HomeIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4v-9.5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
  </svg>
)
const GridIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d="M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
  </svg>
)
const BagIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d="M6 7h12l-1 13H7L6 7Zm3 0a3 3 0 0 1 6 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
  </svg>
)

/** شكل المتجر: name, colours, buttons, corners, icons, light/dark and the home page order, with a live preview. */
export function LookEditor({ catalog, onSaved }: { catalog: AdminCatalog; onSaved: () => void }) {
  const [l, setL] = useState<Look>(() => lookOf({ look: catalog.look ?? undefined }))
  const [night, setNight] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")
  const set = <K extends keyof Look>(k: K, v: Look[K]) => setL((x) => ({ ...x, [k]: v }))

  const pick = <K extends keyof Look>(k: K, list: Choice<K>, label: string) => (
    <div class="look-row">
      <span class="label">{label}</span>
      <div class="chips">
        {list.map((o) => (
          <button key={String(o.value)} type="button" class={l[k] === o.value ? "chip on" : "chip"} aria-pressed={l[k] === o.value} onClick={() => set(k, o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )

  const move = (i: number, by: number) => {
    const home = [...l.home]
    const [x] = home.splice(i, 1)
    home.splice(Math.max(0, Math.min(home.length, i + by)), 0, x)
    set("home", home)
  }

  const save = async () => {
    setBusy(true)
    setMsg("")
    try {
      await api("/api/admin/store", { method: "PUT", body: { look: l } })
      setMsg("انحفظ ✓ اضغط «انشر التغييرات» حتى يشوفه الزبائن.")
      onSaved()
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const vars = lookVars(l, night)
  const shades = [0.9, 0.75, 0.5, 0.25, 0].map((t) => mix(l.accent, "#ffffff", t)).concat([0.25, 0.45].map((t) => mix(l.accent, "#000000", t)))

  return (
    <div class="look">
      <div class="look-form">
        <fieldset>
          <legend>الاسم</legend>
          <div class="row2">
            <label class="field">
              الشعار (حروف لاتينية)
              <input class="input" dir="ltr" value={l.name} maxLength={24} onInput={(e) => set("name", (e.target as HTMLInputElement).value)} />
            </label>
            <label class="field">
              الاسم بالعربي
              <input class="input" value={l.nameAr} maxLength={40} onInput={(e) => set("nameAr", (e.target as HTMLInputElement).value)} />
            </label>
          </div>
          <label class="field">
            سطر تعريفي (يظهر أسفل الموقع وبنتائج البحث)
            <input class="input" value={l.tagline} maxLength={160} onInput={(e) => set("tagline", (e.target as HTMLInputElement).value)} />
          </label>
        </fieldset>

        <fieldset>
          <legend>الألوان</legend>
          <div class="palettes">
            {PALETTES.map((p) => (
              <button
                key={p.name}
                type="button"
                class={l.accent === p.accent && l.accent2 === p.accent2 ? "palette on" : "palette"}
                onClick={() => setL((x) => ({ ...x, accent: p.accent, accent2: p.accent2 }))}
              >
                <span style={{ background: `linear-gradient(135deg, ${p.accent}, ${p.accent2})` }} />
                {p.name}
              </button>
            ))}
          </div>
          <div class="row2">
            <label class="field">
              اللون الرئيسي
              <span class="color-in">
                <input type="color" value={l.accent} onInput={(e) => set("accent", (e.target as HTMLInputElement).value)} />
                <code dir="ltr">{l.accent}</code>
              </span>
            </label>
            <label class="field">
              اللون الثاني للتدرج
              <span class="color-in">
                <input type="color" value={l.accent2} onInput={(e) => set("accent2", (e.target as HTMLInputElement).value)} />
                <code dir="ltr">{l.accent2}</code>
              </span>
            </label>
          </div>
          <div class="shades" aria-label="تدرجات اللون الرئيسي">
            {shades.map((c) => (
              <span key={c} style={{ background: c }} />
            ))}
          </div>
          <p class="muted small">التدرجات تنحسب تلقائياً من اللون الرئيسي، للخلفيات الفاتحة والنصوص والوضع الليلي.</p>
          <label class="check">
            <input type="checkbox" checked={l.tints} onChange={(e) => set("tints", (e.target as HTMLInputElement).checked)} />
            لون هادئ لكل قسم خلف صور المنتجات
          </label>
        </fieldset>

        <fieldset>
          <legend>الأشكال</legend>
          {pick("buttons", BUTTONS, "الأزرار الرئيسية")}
          {pick("radius", RADIUS, "الزوايا")}
          {pick("icons", ICONS, "خط الأيقونات")}
          {pick("indicator", INDICATOR, "القسم المفتوح بالشريط السفلي")}
          {pick("mode", MODE, "المظهر الافتراضي للزوار")}
          <p class="muted small">كل زبونة تقدر تغيّر المظهر لنفسها من «حسابي».</p>
        </fieldset>

        <fieldset>
          <legend>ترتيب الصفحة الرئيسية</legend>
          <ol class="home-order">
            {l.home.map((h, i) => (
              <li key={h.id} class={h.on ? "" : "off"}>
                <label class="check">
                  <input type="checkbox" checked={h.on} onChange={(e) => set("home", l.home.map((x) => (x.id === h.id ? { ...x, on: (e.target as HTMLInputElement).checked } : x)))} />
                  {HOME_BLOCKS.find((b) => b.id === h.id)?.label}
                </label>
                <span class="order-btns">
                  <button type="button" aria-label="لفوق" disabled={i === 0} onClick={() => move(i, -1)}>
                    ↑
                  </button>
                  <button type="button" aria-label="لتحت" disabled={i === l.home.length - 1} onClick={() => move(i, 1)}>
                    ↓
                  </button>
                </span>
              </li>
            ))}
          </ol>
          <p class="muted small">القسم يختفي تلقائياً إذا ما بيه محتوى، مثلاً عدّاد العروض بدون تاريخ نهاية.</p>
        </fieldset>

        {msg ? <p class={msg.includes("✓") ? "muted" : "error"}>{msg}</p> : null}
        <button type="button" class="btn block" disabled={busy} onClick={save} data-testid="save-look">
          {busy ? "جاري الحفظ…" : "حفظ الشكل"}
        </button>
      </div>

      <div class="look-side">
        <div class="chips">
          <button type="button" class={!night ? "chip on" : "chip"} onClick={() => setNight(false)}>
            معاينة نهاري
          </button>
          <button type="button" class={night ? "chip on" : "chip"} onClick={() => setNight(true)}>
            معاينة ليلي
          </button>
        </div>
        <div class={night ? "pv dark" : "pv"} style={vars} aria-label="معاينة">
          <div class="pv-top">
            <strong class="logo">{l.name || "…"}</strong>
            <span class="pv-search">ابحثي عن منتج</span>
          </div>
          <div class="pv-body">
            <div class="chips">
              <span class="chip on">الكل</span>
              <span class="chip">جديد</span>
            </div>
            <div class="pv-cards">
              {[0, 1].map((i) => (
                <div key={i}>
                  <div class={`pv-img tint-${i + 1}`}>
                    <span class="badge">-20%</span>
                  </div>
                  <div class="pv-line" />
                  <strong class="now sale">12,000 د.ع</strong>
                </div>
              ))}
            </div>
            <span class="btn block">أضف للسلة</span>
          </div>
          <div class={`pv-nav ind-${l.indicator}`}>
            <span class="on">
              <span class="tab-icon">
                <HomeIcon />
              </span>
              الرئيسية
            </span>
            <span>
              <span class="tab-icon">
                <GridIcon />
              </span>
              الأقسام
            </span>
            <span>
              <span class="tab-icon">
                <BagIcon />
              </span>
              السلة
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
