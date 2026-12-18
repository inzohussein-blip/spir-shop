import type { Catalog, Info, PageId } from "./types"

/** The store's own pages, in footer order. Their texts are in info-texts.ts (loaded only on those pages). */
export const PAGES: { id: PageId; path: string; title: string; group: "help" | "about" }[] = [
  { id: "shipping", path: "/shipping", title: "التوصيل والدفع", group: "help" },
  { id: "returns", path: "/returns", title: "الاستبدال والإرجاع", group: "help" },
  { id: "faq", path: "/faq", title: "الأسئلة الشائعة", group: "help" },
  { id: "contact", path: "/contact", title: "تواصل معنا", group: "help" },
  { id: "about", path: "/about", title: "من نحن", group: "about" },
  { id: "privacy", path: "/privacy", title: "سياسة الخصوصية", group: "about" },
  { id: "terms", path: "/terms", title: "الشروط والأحكام", group: "about" },
]

export const EMPTY_INFO: Info = { phone: "", whatsapp: "", email: "", instagram: "", facebook: "", tiktok: "", telegram: "", address: "", hours: "", pages: {} }

export const infoOf = (c: Pick<Catalog, "info">): Info => ({ ...EMPTY_INFO, ...(c.info ?? {}), pages: { ...(c.info?.pages ?? {}) } })

/** 07701234567 -> 9647701234567 (for wa.me and tel: links) */
const intl = (phone: string) => {
  const d = phone.replace(/[^\d]/g, "").replace(/^00/, "")
  return d.startsWith("964") ? d : d.startsWith("0") ? "964" + d.slice(1) : d
}

/** A username or a full link, as a link to that site. */
const handleLink = (v: string, base: string) => (/^https?:\/\//.test(v) ? v : base + v.replace(/^@/, ""))

export type Channel = { id: string; label: string; value: string; href: string }

/** Every way to reach the store that the admin filled in, as links. */
export function channels(i: Info, text = ""): Channel[] {
  const out: Channel[] = []
  if (i.whatsapp) out.push({ id: "whatsapp", label: "واتساب", value: i.whatsapp, href: `https://wa.me/${intl(i.whatsapp)}${text ? `?text=${encodeURIComponent(text)}` : ""}` })
  if (i.phone) out.push({ id: "phone", label: "اتصال", value: i.phone, href: `tel:+${intl(i.phone)}` })
  if (i.instagram) out.push({ id: "instagram", label: "إنستغرام", value: i.instagram.replace(/^https?:\/\/(www\.)?instagram\.com\//, "@").replace(/\/$/, ""), href: handleLink(i.instagram, "https://instagram.com/") })
  if (i.tiktok) out.push({ id: "tiktok", label: "تيك توك", value: i.tiktok.replace(/^https?:\/\/(www\.)?tiktok\.com\//, "").replace(/\/$/, ""), href: handleLink(i.tiktok.startsWith("@") || /^https?:/.test(i.tiktok) ? i.tiktok : "@" + i.tiktok, "https://www.tiktok.com/@") })
  if (i.facebook) out.push({ id: "facebook", label: "فيسبوك", value: i.facebook.replace(/^https?:\/\/(www\.)?facebook\.com\//, "").replace(/\/$/, ""), href: handleLink(i.facebook, "https://facebook.com/") })
  if (i.telegram) out.push({ id: "telegram", label: "تلغرام", value: i.telegram.replace(/^https?:\/\/t\.me\//, "@"), href: handleLink(i.telegram, "https://t.me/") })
  if (i.email) out.push({ id: "email", label: "البريد", value: i.email, href: `mailto:${i.email}` })
  return out
}
