export interface Env {
  ASSETS: Fetcher
  MEDIA: R2Bucket
  DB: D1Database
}

export const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  })

export const fail = (error: string, status = 400) => json({ error }, status)

/** Reads a JSON body, refusing other content types and anything over `max` bytes. */
export async function readJson<T>(req: Request, max = 64_000): Promise<T | null> {
  if (!req.headers.get("content-type")?.includes("application/json")) return null
  if (Number(req.headers.get("content-length") ?? 0) > max) return null
  const text = await req.text()
  if (text.length > max) return null
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

/** Changes must come from this site's own pages (the session cookie is also SameSite=Lax). */
export function sameOrigin(req: Request, url: URL): boolean {
  const origin = req.headers.get("origin")
  return !origin || origin === url.origin
}

export function cookie(req: Request, name: string): string | null {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=")
    if (k === name) return v.join("=")
  }
  return null
}

export const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "")

export const b64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")

export const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))

/** Small key/value settings kept in D1 (`store` table). */
export const store = {
  async get<T>(env: Env, key: string): Promise<T | null> {
    const row = await env.DB.prepare("SELECT value FROM store WHERE key = ?1").bind(key).first<{ value: string }>()
    return row ? (JSON.parse(row.value) as T) : null
  },
  set: (env: Env, key: string, value: unknown) =>
    env.DB.prepare("INSERT INTO store (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, JSON.stringify(value)),
}
