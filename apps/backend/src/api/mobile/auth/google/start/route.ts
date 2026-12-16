import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { isAppScheme, SCHEME_COOKIE, webAppUrls } from "../../../../../lib/app-auth"

/**
 * GET /mobile/auth/google/start?scheme=<app scheme> | ?web=<web app url>
 * Opens Google's sign-in page. The app opens this in the system browser.
 */
export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  const scheme = String(req.query.scheme ?? "")
  const web = String(req.query.web ?? "").replace(/\/$/, "")
  let target: string
  if (scheme && isAppScheme(scheme)) target = `app:${scheme}`
  else if (web && webAppUrls().includes(web)) target = `web:${web}`
  else throw new MedusaError(MedusaError.Types.INVALID_DATA, "Unknown app")

  const auth = req.scope.resolve(Modules.AUTH)
  const result = await auth.authenticate("google", {
    url: `${req.protocol}://${req.get("host")}${req.originalUrl}`,
    headers: req.headers as Record<string, string>,
    query: {},
    body: {},
    protocol: req.protocol,
  })
  if (!result.location) throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE, result.error || "Google sign-in is not available")

  // remembered for ~10 minutes, only to know where to send the customer back
  res.cookie(SCHEME_COOKIE, target, { httpOnly: true, secure: req.protocol === "https", sameSite: "lax", maxAge: 10 * 60 * 1000 })
  res.redirect(302, result.location)
}
