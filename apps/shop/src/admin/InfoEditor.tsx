import { useState } from "preact/hooks"
import { api } from "../lib/api"
import { channels, EMPTY_INFO, PAGES } from "../lib/info"
import { DEFAULT_TEXTS, pageText } from "../lib/info-texts"
import type { Catalog, Info, PageId } from "../lib/types"
import type { AdminCatalog } from "./Admin"

const SAVED = "انحفظ ✓ اضغط «انشر التغييرات» حتى يظهر بالمتجر."

/** Saves the whole info object (contact details and page texts go together). */
function useInfo(catalog: AdminCatalog, onSaved: () => void) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")
  const base: Info = { ...EMPTY_INFO, ...(catalog.info ?? {}), pages: { ...(catalog.info?.pages ?? {}) } }
  const save = async (info: Info) => {
    setBusy(true)
    setMsg("")
    try {
      await api("/api/admin/store", { method: "PUT", body: { info } })
      setMsg(SAVED)
      onSaved()
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return { base, busy, msg, save }
}

const FIELDS: { k: keyof Omit<Info, "pages">; label: string; hint?: string; ltr?: boolean }[] = [
  { k: "whatsapp", label: "واتساب", hint: "07701234567", ltr: true },
  { k: "phone", label: "رقم الاتصال", hint: "07701234567", ltr: true },
  { k: "instagram", label: "إنستغرام", hint: "اسم الحساب أو الرابط", ltr: true },
  { k: "tiktok", label: "تيك توك", hint: "اسم الحساب أو الرابط", ltr: true },
  { k: "facebook", label: "فيسبوك", hint: "اسم الصفحة أو الرابط", ltr: true },
  { k: "telegram", label: "تلغرام", hint: "اسم الحساب أو الرابط", ltr: true },
  { k: "email", label: "البريد الإلكتروني", hint: "name@example.com", ltr: true },
  { k: "hours", label: "أوقات العمل", hint: "كل يوم من 10 الصبح لـ 10 بالليل" },
  { k: "address", label: "المدينة أو العنوان", hint: "بغداد، المنصور" },
]

export function ContactEditor({ catalog, onSaved }: { catalog: AdminCatalog; onSaved: () => void }) {
  const { base, busy, msg, save } = useInfo(catalog, onSaved)
  const [v, setV] = useState(base)
  const shown = channels(v)
  return (
    <fieldset>
      <legend>معلومات التواصل</legend>
      <p class="muted small">تظهر بصفحة «تواصل معنا» وأسفل كل صفحات المتجر. أي خانة تتركها فارغة ما تظهر.</p>
      <div class="info-fields">
        {FIELDS.map((f) => (
          <label key={f.k} class="field">
            {f.label}
            <input
              class="input"
              dir={f.ltr ? "ltr" : undefined}
              placeholder={f.hint}
              value={v[f.k]}
              onInput={(e) => setV({ ...v, [f.k]: (e.target as HTMLInputElement).value })}
              data-testid={`info-${f.k}`}
            />
          </label>
        ))}
      </div>
      {shown.length ? (
        <p class="muted small">
          {"الروابط اللي راح تظهر: "}
          {shown.map((c, i) => (
            <span key={c.id}>
              {i ? "، " : ""}
              <a href={c.href} target="_blank" rel="noopener">
                {c.label}
              </a>
            </span>
          ))}
        </p>
      ) : null}
      {msg ? <p class={msg.includes("✓") ? "muted" : "error"}>{msg}</p> : null}
      <button type="button" class="btn" disabled={busy} onClick={() => save({ ...v, pages: base.pages })} data-testid="save-info">
        {busy ? "جاري الحفظ…" : "حفظ"}
      </button>
    </fieldset>
  )
}

export function PagesEditor({ catalog, onSaved }: { catalog: AdminCatalog; onSaved: () => void }) {
  const { base, busy, msg, save } = useInfo(catalog, onSaved)
  const [id, setId] = useState<PageId>("shipping")
  const [texts, setTexts] = useState<Partial<Record<PageId, string>>>(base.pages)
  const page = PAGES.find((p) => p.id === id)!
  const own = texts[id]
  const value = own ?? DEFAULT_TEXTS[id]
  const preview = pageText({ ...(catalog as unknown as Catalog), info: { ...base, pages: { ...texts } } }, id)
  return (
    <fieldset>
      <legend>الصفحات والسياسات</legend>
      <p class="muted small">
        كل صفحة بيها نص أولي يوصف شلون يشتغل المتجر. اقرأه وعدّله حسب سياستك. سطر فارغ بين الفقرات، و«## » بأول السطر عنوان (بصفحة الأسئلة يصير سؤال)، و«- » عنصر بقائمة.
        الكلمات {"{store}"} و{"{fees}"} و{"{days}"} تتبدّل تلقائياً باسم المتجر وأجور ومدة التوصيل.
      </p>
      <nav class="chips scroll" aria-label="الصفحات">
        {PAGES.map((p) => (
          <button key={p.id} type="button" class={p.id === id ? "chip on" : "chip"} onClick={() => setId(p.id)}>
            {p.title}
            {texts[p.id] ? " ✎" : ""}
          </button>
        ))}
      </nav>
      <label class="field">
        {`نص صفحة «${page.title}»`}
        <textarea class="input page-text" rows={16} value={value} onInput={(e) => setTexts({ ...texts, [id]: (e.target as HTMLTextAreaElement).value })} data-testid="page-text" />
      </label>
      <div class="row-end">
        <span class="muted small">{own === undefined ? "هذا النص الأولي." : "نصّك الخاص."}</span>
        {own !== undefined ? (
          <button
            type="button"
            class="btn ghost"
            onClick={() => {
              const next = { ...texts }
              delete next[id]
              setTexts(next)
            }}
          >
            رجّع النص الأولي
          </button>
        ) : null}
        <a class="btn ghost" href={page.path} target="_blank" rel="noopener">
          افتح الصفحة ↗
        </a>
      </div>
      <details class="fold">
        <summary>معاينة النص بعد تبديل الكلمات</summary>
        <div class="fold-body page-preview">{preview}</div>
      </details>
      {msg ? <p class={msg.includes("✓") ? "muted" : "error"}>{msg}</p> : null}
      <button type="button" class="btn" disabled={busy} onClick={() => save({ ...base, pages: texts })} data-testid="save-pages">
        {busy ? "جاري الحفظ…" : "حفظ الصفحات"}
      </button>
    </fieldset>
  )
}
