import { normalizePhone } from "../src/lib/pricing"
import { b64url, cookie, type Env, fail, fromB64url, json, readJson, store, text } from "./http"

/**
 * Accounts by phone number and password. The session is a signed cookie, so no
 * session table is needed; one row read per request checks the user still exists
 * and has not changed the password since (session_version).
 */

export type Role = "customer" | "admin" | "owner"
export type User = { id: number; phone: string; name: string; role: Role; session_version: number; created_at?: number }

const COOKIE = "spir_s"
const DAY = 86_400_000
const SESSION_DAYS = 60
// PBKDF2 runs inside the Worker's CPU budget (10 ms on the free plan), so the cost is
// kept moderate; login attempts are rate-limited below to make guessing slow anyway.
const ITERATIONS = 20_000

const enc = new TextEncoder()

async function pbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256))
}

const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.reduce((d, x, i) => d | (x ^ b[i]), 0) === 0

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return `pbkdf2$${ITERATIONS}$${b64url(salt)}$${b64url(await pbkdf2(password, salt, ITERATIONS))}`
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [kind, iter, salt, hash] = stored.split("$")
  if (kind !== "pbkdf2") return false
  return equal(await pbkdf2(password, fromB64url(salt), Number(iter)), fromB64url(hash))
}

let secretKey: CryptoKey | null = null

/** HMAC key for session cookies: made once, kept in D1, cached per Worker instance. */
async function sessionKey(env: Env): Promise<CryptoKey> {
  if (secretKey) return secretKey
  await env.DB.prepare("INSERT OR IGNORE INTO store (key, value) VALUES ('session_secret', ?1)")
    .bind(JSON.stringify(b64url(crypto.getRandomValues(new Uint8Array(32)))))
    .run()
  const secret = (await store.get<string>(env, "session_secret"))!
  secretKey = await crypto.subtle.importKey("raw", fromB64url(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"])
  return secretKey
}

async function sessionCookie(env: Env, user: User, secure: boolean): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify({ u: user.id, v: user.session_version, e: Date.now() + SESSION_DAYS * DAY })))
  const sig = b64url(await crypto.subtle.sign("HMAC", await sessionKey(env), enc.encode(payload)))
  return `${COOKIE}=${payload}.${sig}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86_400}${secure ? "; Secure" : ""}`
}

const clearCookie = (secure: boolean) => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`

/** The signed-in user, or null. */
export async function currentUser(req: Request, env: Env): Promise<User | null> {
  const raw = cookie(req, COOKIE)
  if (!raw) return null
  const [payload, sig] = raw.split(".")
  if (!payload || !sig) return null
  let ok = false
  try {
    ok = await crypto.subtle.verify("HMAC", await sessionKey(env), fromB64url(sig), enc.encode(payload))
  } catch {
    return null
  }
  if (!ok) return null
  const s = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as { u: number; v: number; e: number }
  if (s.e < Date.now()) return null
  const user = await env.DB.prepare("SELECT id, phone, name, role, session_version, created_at FROM users WHERE id = ?1").bind(s.u).first<User>()
  return user && user.session_version === s.v ? user : null
}

export const isStaff = (u: User | null): u is User => u?.role === "admin" || u?.role === "owner"

const publicUser = (u: User) => ({ id: u.id, name: u.name, phone: u.phone, role: u.role, since: u.created_at })

/* ---------- rate limit: 8 failed tries per phone or per address in 15 minutes ---------- */

async function tooManyAttempts(env: Env, keys: string[]): Promise<boolean> {
  const since = Date.now() - 15 * 60_000
  const row = await env.DB.prepare(
    `SELECT MAX(n) AS n FROM (SELECT COUNT(*) AS n FROM login_attempts WHERE at > ?1 AND key IN (${keys.map((_, i) => `?${i + 2}`).join(",")}) GROUP BY key)`,
  )
    .bind(since, ...keys)
    .first<{ n: number | null }>()
  return (row?.n ?? 0) >= 8
}

const recordFailure = (env: Env, keys: string[]) =>
  env.DB.batch([
    ...keys.map((k) => env.DB.prepare("INSERT INTO login_attempts (key, at) VALUES (?1, ?2)").bind(k, Date.now())),
    env.DB.prepare("DELETE FROM login_attempts WHERE at < ?1").bind(Date.now() - DAY),
  ])

/* ---------- routes ---------- */

type Body = { name?: unknown; phone?: unknown; password?: unknown; current?: unknown; next?: unknown; code?: unknown }

const passwordProblem = (p: unknown) => (typeof p !== "string" || p.length < 8 ? "كلمة السر لازم تكون 8 أحرف أو أكثر" : p.length > 128 ? "كلمة السر طويلة" : null)

export async function authRoutes(req: Request, url: URL, env: Env): Promise<Response | null> {
  const secure = url.protocol === "https:"
  const path = url.pathname
  const ip = req.headers.get("cf-connecting-ip") ?? "local"

  if (path === "/api/me" && req.method === "GET") {
    const user = await currentUser(req, env)
    const needsOwner = !user && (await store.get<string>(env, "setup_code")) !== null
    return json({ user: user ? publicUser(user) : null, needsOwner })
  }

  if (req.method !== "POST" && req.method !== "PUT") return null
  const body = await readJson<Body>(req)
  if (!body) return fail("طلب غير صحيح")

  if (path === "/api/auth/login") {
    const phone = typeof body.phone === "string" ? normalizePhone(body.phone) : null
    if (!phone || typeof body.password !== "string") return fail("اكتبي الرقم وكلمة السر")
    const keys = [`phone:${phone}`, `ip:${ip}`]
    if (await tooManyAttempts(env, keys)) return fail("محاولات كثيرة. انتظري ربع ساعة وجربي مرة ثانية.", 429)
    const row = await env.DB.prepare("SELECT id, phone, name, role, session_version, created_at, pass_hash FROM users WHERE phone = ?1").bind(phone).first<User & { pass_hash: string }>()
    if (!row || !(await checkPassword(body.password, row.pass_hash))) {
      await recordFailure(env, keys)
      return fail("الرقم أو كلمة السر غير صحيحة", 401)
    }
    return json({ user: publicUser(row) }, 200, { "set-cookie": await sessionCookie(env, row, secure) })
  }

  // Customer sign-up, or the owner's first account with the one-time setup code.
  if (path === "/api/auth/register") {
    const name = text(body.name, 60)
    const phone = typeof body.phone === "string" ? normalizePhone(body.phone) : null
    const problem = passwordProblem(body.password)
    if (name.length < 2) return fail("اكتبي الاسم")
    if (!phone) return fail("رقم الهاتف لازم يكون عراقي مثل 07701234567")
    if (problem) return fail(problem)
    let role: Role = "customer"
    if (body.code !== undefined) {
      const code = await store.get<string>(env, "setup_code")
      if (await tooManyAttempts(env, [`ip:${ip}`])) return fail("محاولات كثيرة. انتظري ربع ساعة.", 429)
      if (!code || typeof body.code !== "string" || body.code.trim() !== code) {
        await recordFailure(env, [`ip:${ip}`])
        return fail("رمز الإعداد غير صحيح", 403)
      }
      role = "owner"
    }
    const exists = await env.DB.prepare("SELECT id FROM users WHERE phone = ?1").bind(phone).first()
    if (exists && role !== "owner") return fail("هذا الرقم مسجّل. سجّلي دخول.", 409)
    const hash = await hashPassword(body.password as string)
    const stmts = [
      exists
        ? env.DB.prepare("UPDATE users SET name = ?2, pass_hash = ?3, role = 'owner', session_version = session_version + 1 WHERE phone = ?1").bind(phone, name, hash)
        : env.DB.prepare("INSERT INTO users (phone, name, pass_hash, role, created_at) VALUES (?1, ?2, ?3, ?4, ?5)").bind(phone, name, hash, role, Date.now()),
    ]
    if (role === "owner") stmts.push(env.DB.prepare("DELETE FROM store WHERE key = 'setup_code'"))
    await env.DB.batch(stmts)
    const user = (await env.DB.prepare("SELECT id, phone, name, role, session_version, created_at FROM users WHERE phone = ?1").bind(phone).first<User>())!
    return json({ user: publicUser(user) }, 201, { "set-cookie": await sessionCookie(env, user, secure) })
  }

  if (path === "/api/auth/logout") return json({ ok: true }, 200, { "set-cookie": clearCookie(secure) })

  if (path === "/api/me/password") {
    const user = await currentUser(req, env)
    if (!user) return fail("سجّلي دخول أولاً", 401)
    const problem = passwordProblem(body.next)
    if (problem) return fail(problem)
    const row = (await env.DB.prepare("SELECT pass_hash FROM users WHERE id = ?1").bind(user.id).first<{ pass_hash: string }>())!
    if (typeof body.current !== "string" || !(await checkPassword(body.current, row.pass_hash))) return fail("كلمة السر الحالية غير صحيحة", 403)
    await env.DB.prepare("UPDATE users SET pass_hash = ?2, session_version = session_version + 1 WHERE id = ?1")
      .bind(user.id, await hashPassword(body.next as string))
      .run()
    // Other devices are signed out; this one gets a fresh cookie.
    return json({ ok: true }, 200, { "set-cookie": await sessionCookie(env, { ...user, session_version: user.session_version + 1 }, secure) })
  }

  if (path === "/api/me/profile") {
    const user = await currentUser(req, env)
    if (!user) return fail("سجّلي دخول أولاً", 401)
    const name = text(body.name, 60)
    if (name.length < 2) return fail("اكتبي الاسم")
    await env.DB.prepare("UPDATE users SET name = ?2 WHERE id = ?1").bind(user.id, name).run()
    return json({ user: publicUser({ ...user, name }) })
  }

  // Deletes the account. Past orders stay (the store needs them for its accounts) but no longer point to it.
  if (path === "/api/me/delete") {
    const user = await currentUser(req, env)
    if (!user) return fail("سجّلي دخول أولاً", 401)
    if (user.role !== "customer") return fail("حساب الإدارة ما ينحذف من هنا. المالك يشيله من فريق الإدارة أولاً.", 403)
    const row = (await env.DB.prepare("SELECT pass_hash FROM users WHERE id = ?1").bind(user.id).first<{ pass_hash: string }>())!
    if (typeof body.password !== "string" || !(await checkPassword(body.password, row.pass_hash))) return fail("كلمة السر غير صحيحة", 403)
    await env.DB.batch([env.DB.prepare("UPDATE orders SET user_id = NULL WHERE user_id = ?1").bind(user.id), env.DB.prepare("DELETE FROM users WHERE id = ?1").bind(user.id)])
    return json({ ok: true }, 200, { "set-cookie": clearCookie(secure) })
  }

  return null
}
