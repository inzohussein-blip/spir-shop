/**
 * Google sign-in for the apps. Google only redirects to https addresses that
 * are registered in the Google console, so it always comes back to the server
 * (/mobile/auth/google/callback); the server then hands the code to the app:
 *  - Android / iOS: a deep link "<scheme>://auth/google?code=...&state=..."
 *    (each store's app has its own scheme, remembered in a short cookie)
 *  - web app: "<WEB_APP_URL>/auth/google?code=...&state=..."
 * The app finishes with Medusa's POST /auth/customer/google/callback.
 */
export const SCHEME_COOKIE = "spir_app_scheme"

/** App schemes: letters, digits and + - . only, never a web or script scheme. */
export function isAppScheme(s: string) {
  return /^[a-z][a-z0-9+.-]{1,40}$/.test(s) && !["http", "https", "javascript", "data", "file", "vbscript"].includes(s)
}

/** Web app addresses allowed as a return address (WEB_APP_URLS, comma separated). */
export function webAppUrls(): string[] {
  return (process.env.WEB_APP_URLS || process.env.WEB_APP_URL || "")
    .split(",")
    .map((u) => u.trim().replace(/\/$/, ""))
    .filter((u) => /^https?:\/\//.test(u))
}
