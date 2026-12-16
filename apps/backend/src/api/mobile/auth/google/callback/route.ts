import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { isAppScheme, SCHEME_COOKIE, webAppUrls } from "../../../../../lib/app-auth"

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")

function readCookie(req: MedusaRequest, name: string) {
  const raw = String(req.headers.cookie ?? "")
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=")
    if (k === name) return decodeURIComponent(v.join("="))
  }
  return ""
}

/**
 * GET /mobile/auth/google/callback?code=&state= (registered in the Google console)
 * Sends the customer back to the app that started the sign-in, with the code.
 */
export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  const target = readCookie(req, SCHEME_COOKIE)
  const params = new URLSearchParams()
  for (const k of ["code", "state", "error"]) {
    const v = req.query[k]
    if (typeof v === "string") params.set(k, v)
  }
  let url = ""
  if (target.startsWith("app:") && isAppScheme(target.slice(4))) url = `${target.slice(4)}://auth/google?${params}`
  else if (target.startsWith("web:") && webAppUrls().includes(target.slice(4))) url = `${target.slice(4)}/auth/google?${params}`

  res.clearCookie(SCHEME_COOKIE)
  res.setHeader("Cache-Control", "no-store")
  if (!url) {
    res.status(400).send("انتهت مهلة تسجيل الدخول، ارجع للتطبيق وحاول مرة ثانية.")
    return
  }
  // A page instead of a bare redirect: some browsers only open app links from a page or a tap
  res.setHeader("Content-Type", "text/html; charset=utf-8")
  res.send(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0;url=${esc(url)}"><title>تسجيل الدخول</title>
<style>body{font-family:system-ui,sans-serif;display:flex;min-height:90vh;align-items:center;justify-content:center;text-align:center}a{display:inline-block;margin-top:16px;padding:12px 24px;border-radius:24px;background:#343434;color:#fff;text-decoration:none}</style></head>
<body><div><p>تم تسجيل الدخول، جاري الرجوع للتطبيق...</p><a href="${esc(url)}">الرجوع للتطبيق</a></div>
<script>location.replace(${JSON.stringify(url)})</script></body></html>`)
}
