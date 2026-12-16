const nf = new Intl.NumberFormat("en-US")

/** "25,000 د.ع" (Latin digits read best in prices). */
export const iqd = (n: number) => `${nf.format(n)} د.ع`

/** Arabic search normalisation: no diacritics or tatweel, one form of alef, ya and ta marbuta. */
export function normalizeAr(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .trim()
}
