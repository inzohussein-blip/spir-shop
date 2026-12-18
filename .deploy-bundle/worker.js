var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/lib/pricing.ts
var PROVINCES = [
  "\u0628\u063A\u062F\u0627\u062F",
  "\u0627\u0644\u0628\u0635\u0631\u0629",
  "\u0646\u064A\u0646\u0648\u0649",
  "\u0623\u0631\u0628\u064A\u0644",
  "\u0627\u0644\u0633\u0644\u064A\u0645\u0627\u0646\u064A\u0629",
  "\u062F\u0647\u0648\u0643",
  "\u0643\u0631\u0643\u0648\u0643",
  "\u0627\u0644\u0646\u062C\u0641",
  "\u0643\u0631\u0628\u0644\u0627\u0621",
  "\u0628\u0627\u0628\u0644",
  "\u0627\u0644\u0623\u0646\u0628\u0627\u0631",
  "\u062F\u064A\u0627\u0644\u0649",
  "\u0635\u0644\u0627\u062D \u0627\u0644\u062F\u064A\u0646",
  "\u0648\u0627\u0633\u0637",
  "\u0630\u064A \u0642\u0627\u0631",
  "\u0645\u064A\u0633\u0627\u0646",
  "\u0627\u0644\u0645\u062B\u0646\u0649",
  "\u0627\u0644\u0642\u0627\u062F\u0633\u064A\u0629",
  "\u062D\u0644\u0628\u062C\u0629"
];
var round250 = /* @__PURE__ */ __name((n) => Math.round(n / 250) * 250, "round250");
function discountOf(p) {
  const base = p.variants[0]?.price ?? 0;
  if (!p.sale || !base || p.sale >= base) return 0;
  return 1 - p.sale / base;
}
__name(discountOf, "discountOf");
function priceOf(p, v = p.variants[0]) {
  const off = discountOf(p);
  if (!off) return { now: v.price, was: null };
  return { now: v === p.variants[0] ? p.sale : round250(v.price * (1 - off)), was: v.price };
}
__name(priceOf, "priceOf");
function totals(catalog, cart, province) {
  const byHandle = new Map(catalog.products.map((p) => [p.handle, p]));
  const lines = [];
  const missing = [];
  for (const line of cart) {
    const product = byHandle.get(line.handle);
    const variantObj = product?.variants.find((v) => v.title === line.variant);
    const qty = Math.floor(line.qty);
    if (!product || !variantObj || !(qty >= 1)) {
      missing.push(line);
      continue;
    }
    const { now, was } = priceOf(product, variantObj);
    lines.push({ ...line, qty, product, variantObj, unit: now, was, total: now * qty });
  }
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const fee = province === "\u0628\u063A\u062F\u0627\u062F" ? catalog.settings.delivery.baghdad : catalog.settings.delivery.other;
  const delivery = !lines.length || subtotal >= catalog.settings.freeDeliveryOver ? 0 : fee;
  return { lines, subtotal, delivery, total: subtotal + delivery, count, missing };
}
__name(totals, "totals");
function normalizePhone(input) {
  const digits = input.replace(/[\s\-()]/g, "").replace(/[٠-٩]/g, (d) => String("\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669".indexOf(d)));
  const local = digits.replace(/^(\+|00)964/, "0");
  return /^07[3-9]\d{8}$/.test(local) ? local : null;
}
__name(normalizePhone, "normalizePhone");

// worker/http.ts
var json = /* @__PURE__ */ __name((body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
}), "json");
var fail = /* @__PURE__ */ __name((error, status = 400) => json({ error }, status), "fail");
async function readJson(req, max = 64e3) {
  if (!req.headers.get("content-type")?.includes("application/json")) return null;
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  const text3 = await req.text();
  if (text3.length > max) return null;
  try {
    return JSON.parse(text3);
  } catch {
    return null;
  }
}
__name(readJson, "readJson");
function sameOrigin(req, url) {
  const origin = req.headers.get("origin");
  return !origin || origin === url.origin;
}
__name(sameOrigin, "sameOrigin");
function cookie(req, name) {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}
__name(cookie, "cookie");
var text = /* @__PURE__ */ __name((v, max) => typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "", "text");
var b64url = /* @__PURE__ */ __name((bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "b64url");
var fromB64url = /* @__PURE__ */ __name((s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)), "fromB64url");
var store = {
  async get(env, key) {
    const row = await env.DB.prepare("SELECT value FROM store WHERE key = ?1").bind(key).first();
    return row ? JSON.parse(row.value) : null;
  },
  set: /* @__PURE__ */ __name((env, key, value) => env.DB.prepare("INSERT INTO store (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, JSON.stringify(value)), "set")
};

// worker/auth.ts
var COOKIE = "spir_s";
var DAY = 864e5;
var SESSION_DAYS = 60;
var ITERATIONS = 2e4;
var enc = new TextEncoder();
async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
}
__name(pbkdf2, "pbkdf2");
var equal = /* @__PURE__ */ __name((a, b) => a.length === b.length && a.reduce((d, x, i) => d | x ^ b[i], 0) === 0, "equal");
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERATIONS}$${b64url(salt)}$${b64url(await pbkdf2(password, salt, ITERATIONS))}`;
}
__name(hashPassword, "hashPassword");
async function checkPassword(password, stored) {
  const [kind, iter, salt, hash2] = stored.split("$");
  if (kind !== "pbkdf2") return false;
  return equal(await pbkdf2(password, fromB64url(salt), Number(iter)), fromB64url(hash2));
}
__name(checkPassword, "checkPassword");
var secretKey = null;
async function sessionKey(env) {
  if (secretKey) return secretKey;
  await env.DB.prepare("INSERT OR IGNORE INTO store (key, value) VALUES ('session_secret', ?1)").bind(JSON.stringify(b64url(crypto.getRandomValues(new Uint8Array(32))))).run();
  const secret = await store.get(env, "session_secret");
  secretKey = await crypto.subtle.importKey("raw", fromB64url(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  return secretKey;
}
__name(sessionKey, "sessionKey");
async function sessionCookie(env, user, secure) {
  const payload = b64url(enc.encode(JSON.stringify({ u: user.id, v: user.session_version, e: Date.now() + SESSION_DAYS * DAY })));
  const sig = b64url(await crypto.subtle.sign("HMAC", await sessionKey(env), enc.encode(payload)));
  return `${COOKIE}=${payload}.${sig}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure ? "; Secure" : ""}`;
}
__name(sessionCookie, "sessionCookie");
var clearCookie = /* @__PURE__ */ __name((secure) => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`, "clearCookie");
async function currentUser(req, env) {
  const raw = cookie(req, COOKIE);
  if (!raw) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  let ok = false;
  try {
    ok = await crypto.subtle.verify("HMAC", await sessionKey(env), fromB64url(sig), enc.encode(payload));
  } catch {
    return null;
  }
  if (!ok) return null;
  const s = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
  if (s.e < Date.now()) return null;
  const user = await env.DB.prepare("SELECT id, phone, name, role, session_version, created_at FROM users WHERE id = ?1").bind(s.u).first();
  return user && user.session_version === s.v ? user : null;
}
__name(currentUser, "currentUser");
var isStaff = /* @__PURE__ */ __name((u) => u?.role === "admin" || u?.role === "owner", "isStaff");
var publicUser = /* @__PURE__ */ __name((u) => ({ id: u.id, name: u.name, phone: u.phone, role: u.role, since: u.created_at }), "publicUser");
async function tooManyAttempts(env, keys) {
  const since = Date.now() - 15 * 6e4;
  const row = await env.DB.prepare(
    `SELECT MAX(n) AS n FROM (SELECT COUNT(*) AS n FROM login_attempts WHERE at > ?1 AND key IN (${keys.map((_, i) => `?${i + 2}`).join(",")}) GROUP BY key)`
  ).bind(since, ...keys).first();
  return (row?.n ?? 0) >= 8;
}
__name(tooManyAttempts, "tooManyAttempts");
var recordFailure = /* @__PURE__ */ __name((env, keys) => env.DB.batch([
  ...keys.map((k) => env.DB.prepare("INSERT INTO login_attempts (key, at) VALUES (?1, ?2)").bind(k, Date.now())),
  env.DB.prepare("DELETE FROM login_attempts WHERE at < ?1").bind(Date.now() - DAY)
]), "recordFailure");
var passwordProblem = /* @__PURE__ */ __name((p) => typeof p !== "string" || p.length < 8 ? "\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631 \u0644\u0627\u0632\u0645 \u062A\u0643\u0648\u0646 8 \u0623\u062D\u0631\u0641 \u0623\u0648 \u0623\u0643\u062B\u0631" : p.length > 128 ? "\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631 \u0637\u0648\u064A\u0644\u0629" : null, "passwordProblem");
async function authRoutes(req, url, env) {
  const secure = url.protocol === "https:";
  const path = url.pathname;
  const ip = req.headers.get("cf-connecting-ip") ?? "local";
  if (path === "/api/me" && req.method === "GET") {
    const user = await currentUser(req, env);
    const needsOwner = !user && await store.get(env, "setup_code") !== null;
    return json({ user: user ? publicUser(user) : null, needsOwner });
  }
  if (req.method !== "POST" && req.method !== "PUT") return null;
  const body = await readJson(req);
  if (!body) return fail("\u0637\u0644\u0628 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D");
  if (path === "/api/auth/login") {
    const phone = typeof body.phone === "string" ? normalizePhone(body.phone) : null;
    if (!phone || typeof body.password !== "string") return fail("\u0627\u0643\u062A\u0628\u064A \u0627\u0644\u0631\u0642\u0645 \u0648\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631");
    const keys = [`phone:${phone}`, `ip:${ip}`];
    if (await tooManyAttempts(env, keys)) return fail("\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062B\u064A\u0631\u0629. \u0627\u0646\u062A\u0638\u0631\u064A \u0631\u0628\u0639 \u0633\u0627\u0639\u0629 \u0648\u062C\u0631\u0628\u064A \u0645\u0631\u0629 \u062B\u0627\u0646\u064A\u0629.", 429);
    const row = await env.DB.prepare("SELECT id, phone, name, role, session_version, created_at, pass_hash FROM users WHERE phone = ?1").bind(phone).first();
    if (!row || !await checkPassword(body.password, row.pass_hash)) {
      await recordFailure(env, keys);
      return fail("\u0627\u0644\u0631\u0642\u0645 \u0623\u0648 \u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629", 401);
    }
    return json({ user: publicUser(row) }, 200, { "set-cookie": await sessionCookie(env, row, secure) });
  }
  if (path === "/api/auth/register") {
    const name = text(body.name, 60);
    const phone = typeof body.phone === "string" ? normalizePhone(body.phone) : null;
    const problem = passwordProblem(body.password);
    if (name.length < 2) return fail("\u0627\u0643\u062A\u0628\u064A \u0627\u0644\u0627\u0633\u0645");
    if (!phone) return fail("\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0639\u0631\u0627\u0642\u064A \u0645\u062B\u0644 07701234567");
    if (problem) return fail(problem);
    let role = "customer";
    if (body.code !== void 0) {
      const code = await store.get(env, "setup_code");
      if (await tooManyAttempts(env, [`ip:${ip}`])) return fail("\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062B\u064A\u0631\u0629. \u0627\u0646\u062A\u0638\u0631\u064A \u0631\u0628\u0639 \u0633\u0627\u0639\u0629.", 429);
      if (!code || typeof body.code !== "string" || body.code.trim() !== code) {
        await recordFailure(env, [`ip:${ip}`]);
        return fail("\u0631\u0645\u0632 \u0627\u0644\u0625\u0639\u062F\u0627\u062F \u063A\u064A\u0631 \u0635\u062D\u064A\u062D", 403);
      }
      role = "owner";
    }
    const exists = await env.DB.prepare("SELECT id FROM users WHERE phone = ?1").bind(phone).first();
    if (exists && role !== "owner") return fail("\u0647\u0630\u0627 \u0627\u0644\u0631\u0642\u0645 \u0645\u0633\u062C\u0651\u0644. \u0633\u062C\u0651\u0644\u064A \u062F\u062E\u0648\u0644.", 409);
    const hash2 = await hashPassword(body.password);
    const stmts = [
      exists ? env.DB.prepare("UPDATE users SET name = ?2, pass_hash = ?3, role = 'owner', session_version = session_version + 1 WHERE phone = ?1").bind(phone, name, hash2) : env.DB.prepare("INSERT INTO users (phone, name, pass_hash, role, created_at) VALUES (?1, ?2, ?3, ?4, ?5)").bind(phone, name, hash2, role, Date.now())
    ];
    if (role === "owner") stmts.push(env.DB.prepare("DELETE FROM store WHERE key = 'setup_code'"));
    await env.DB.batch(stmts);
    const user = await env.DB.prepare("SELECT id, phone, name, role, session_version, created_at FROM users WHERE phone = ?1").bind(phone).first();
    return json({ user: publicUser(user) }, 201, { "set-cookie": await sessionCookie(env, user, secure) });
  }
  if (path === "/api/auth/logout") return json({ ok: true }, 200, { "set-cookie": clearCookie(secure) });
  if (path === "/api/me/password") {
    const user = await currentUser(req, env);
    if (!user) return fail("\u0633\u062C\u0651\u0644\u064A \u062F\u062E\u0648\u0644 \u0623\u0648\u0644\u0627\u064B", 401);
    const problem = passwordProblem(body.next);
    if (problem) return fail(problem);
    const row = await env.DB.prepare("SELECT pass_hash FROM users WHERE id = ?1").bind(user.id).first();
    if (typeof body.current !== "string" || !await checkPassword(body.current, row.pass_hash)) return fail("\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629", 403);
    await env.DB.prepare("UPDATE users SET pass_hash = ?2, session_version = session_version + 1 WHERE id = ?1").bind(user.id, await hashPassword(body.next)).run();
    return json({ ok: true }, 200, { "set-cookie": await sessionCookie(env, { ...user, session_version: user.session_version + 1 }, secure) });
  }
  if (path === "/api/me/profile") {
    const user = await currentUser(req, env);
    if (!user) return fail("\u0633\u062C\u0651\u0644\u064A \u062F\u062E\u0648\u0644 \u0623\u0648\u0644\u0627\u064B", 401);
    const name = text(body.name, 60);
    if (name.length < 2) return fail("\u0627\u0643\u062A\u0628\u064A \u0627\u0644\u0627\u0633\u0645");
    await env.DB.prepare("UPDATE users SET name = ?2 WHERE id = ?1").bind(user.id, name).run();
    return json({ user: publicUser({ ...user, name }) });
  }
  if (path === "/api/me/delete") {
    const user = await currentUser(req, env);
    if (!user) return fail("\u0633\u062C\u0651\u0644\u064A \u062F\u062E\u0648\u0644 \u0623\u0648\u0644\u0627\u064B", 401);
    if (user.role !== "customer") return fail("\u062D\u0633\u0627\u0628 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0645\u0627 \u064A\u0646\u062D\u0630\u0641 \u0645\u0646 \u0647\u0646\u0627. \u0627\u0644\u0645\u0627\u0644\u0643 \u064A\u0634\u064A\u0644\u0647 \u0645\u0646 \u0641\u0631\u064A\u0642 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0623\u0648\u0644\u0627\u064B.", 403);
    const row = await env.DB.prepare("SELECT pass_hash FROM users WHERE id = ?1").bind(user.id).first();
    if (typeof body.password !== "string" || !await checkPassword(body.password, row.pass_hash)) return fail("\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629", 403);
    await env.DB.batch([env.DB.prepare("UPDATE orders SET user_id = NULL WHERE user_id = ?1").bind(user.id), env.DB.prepare("DELETE FROM users WHERE id = ?1").bind(user.id)]);
    return json({ ok: true }, 200, { "set-cookie": clearCookie(secure) });
  }
  return null;
}
__name(authRoutes, "authRoutes");

// worker/catalog.ts
var VERSION_KEY = "catalog/version.json";
var VERSION_TTL = 60;
async function draftCatalog(env) {
  const [rows, meta] = await Promise.all([
    env.DB.prepare("SELECT data FROM products WHERE status = 'active' ORDER BY sort, handle").all(),
    env.DB.prepare("SELECT key, value FROM store WHERE key IN ('categories', 'brands', 'banners', 'settings', 'look', 'info')").all()
  ]);
  const m = Object.fromEntries(meta.results.map((r) => [r.key, JSON.parse(r.value)]));
  return {
    settings: m.settings,
    categories: m.categories ?? [],
    brands: m.brands ?? [],
    banners: m.banners ?? [],
    ...m.look ? { look: m.look } : {},
    ...m.info ? { info: m.info } : {},
    products: rows.results.map((r) => JSON.parse(r.data))
  };
}
__name(draftCatalog, "draftCatalog");
async function hash(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 10);
}
__name(hash, "hash");
var DAY2 = 864e5;
async function topSold(env, since, limit) {
  const rows = await env.DB.prepare(
    "SELECT json_extract(j.value, '$.handle') AS handle, MAX(json_extract(j.value, '$.title')) AS title, SUM(json_extract(j.value, '$.qty')) AS qty FROM orders, json_each(orders.items) AS j WHERE orders.created_at >= ?1 AND orders.status != 'cancelled' GROUP BY handle ORDER BY qty DESC, handle LIMIT ?2"
  ).bind(since, limit).all();
  return rows.results.map((r) => ({ ...r, qty: Number(r.qty) }));
}
__name(topSold, "topSold");
async function publish(env, origin) {
  const draft = await draftCatalog(env);
  if (!draft.settings) throw new Error("no settings");
  const live = new Set(draft.products.map((p) => p.handle));
  const best = (await topSold(env, Date.now() - 30 * DAY2, 20)).map((r) => r.handle).filter((h) => live.has(h)).slice(0, 10);
  const body = best.length ? { ...draft, bestSellers: best } : draft;
  const version = await hash(JSON.stringify(body));
  await env.MEDIA.put(`catalog/${version}.json`, JSON.stringify({ version, ...body }), { httpMetadata: { contentType: "application/json" } });
  await env.MEDIA.put(VERSION_KEY, JSON.stringify({ catalog: version }), { httpMetadata: { contentType: "application/json" } });
  await env.DB.batch([store.set(env, "published_version", version), store.set(env, "dirty", false)]);
  await caches.default.delete(new Request(`${origin}/data/version.json`));
  return { version, products: body.products.length };
}
__name(publish, "publish");
async function serveData(req, url, env, ctx) {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response(null, { status: 405 });
  const cache = caches.default;
  if (url.pathname === "/data/version.json") {
    const key = new Request(`${url.origin}/data/version.json`);
    const hit = await cache.match(key);
    if (hit) return browserNoCache(hit);
    const obj = await env.MEDIA.get(VERSION_KEY);
    if (!obj) return env.ASSETS.fetch(req);
    const res = new Response(obj.body, { headers: { "content-type": "application/json", "cache-control": `public, max-age=${VERSION_TTL}` } });
    ctx.waitUntil(cache.put(key, res.clone()));
    return browserNoCache(res);
  }
  if (url.pathname === "/data/catalog.json") {
    const v = url.searchParams.get("v") ?? "";
    if (/^[0-9a-f]{10}$/.test(v)) {
      const key = new Request(`${url.origin}/data/catalog.json?v=${v}`);
      const hit = await cache.match(key);
      if (hit) return hit;
      const obj = await env.MEDIA.get(`catalog/${v}.json`);
      if (obj) {
        const res2 = new Response(obj.body, { headers: { "content-type": "application/json", "cache-control": "public, max-age=31536000, immutable" } });
        ctx.waitUntil(cache.put(key, res2.clone()));
        return res2;
      }
    }
    const res = await env.ASSETS.fetch(new Request(`${url.origin}/data/catalog.json`));
    return new Response(res.body, { status: res.status, headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } });
  }
  return env.ASSETS.fetch(req);
}
__name(serveData, "serveData");
function browserNoCache(res) {
  const out = new Response(res.body, res);
  out.headers.set("cache-control", "no-cache");
  return out;
}
__name(browserNoCache, "browserNoCache");
async function liveCatalog(env, origin) {
  const v = await store.get(env, "published_version");
  if (v) {
    const obj = await env.MEDIA.get(`catalog/${v}.json`);
    if (obj) return obj.json();
  }
  return (await env.ASSETS.fetch(new Request(`${origin}/data/catalog.json`))).json();
}
__name(liveCatalog, "liveCatalog");

// src/lib/look.ts
var HOME_BLOCKS = [
  { id: "banners", label: "\u0627\u0644\u0628\u0627\u0646\u0631\u0627\u062A" },
  { id: "countdown", label: "\u0639\u062F\u0651\u0627\u062F \u0627\u0644\u0639\u0631\u0648\u0636" },
  { id: "categories", label: "\u062F\u0648\u0627\u0626\u0631 \u0627\u0644\u0623\u0642\u0633\u0627\u0645" },
  { id: "offers", label: "\u0639\u0631\u0648\u0636 \u0627\u0644\u0623\u0633\u0628\u0648\u0639" },
  { id: "best", label: "\u0627\u0644\u0623\u0643\u062B\u0631 \u0645\u0628\u064A\u0639\u0627\u064B" },
  { id: "brands", label: "\u0627\u0644\u0645\u0627\u0631\u0643\u0627\u062A" },
  { id: "new", label: "\u0648\u0635\u0644 \u062D\u062F\u064A\u062B\u0627\u064B" },
  { id: "all", label: "\u0643\u0644 \u0627\u0644\u0645\u0646\u062A\u062C\u0627\u062A" }
];
var DEFAULT_LOOK = {
  name: "SPIR",
  nameAr: "\u0633\u0628\u064A\u0631",
  tagline: "\u0645\u0633\u062A\u062D\u0636\u0631\u0627\u062A \u062A\u062C\u0645\u064A\u0644 \u0623\u0635\u0644\u064A\u0629\u060C \u062A\u0648\u0635\u064A\u0644 \u0644\u0643\u0644 \u0645\u062D\u0627\u0641\u0638\u0627\u062A \u0627\u0644\u0639\u0631\u0627\u0642 \u0648\u0627\u0644\u062F\u0641\u0639 \u0639\u0646\u062F \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645.",
  accent: "#e8336d",
  accent2: "#ff8a5c",
  buttons: "dark",
  radius: "soft",
  icons: "regular",
  indicator: "pill",
  mode: "light",
  tints: true,
  home: HOME_BLOCKS.map((b) => ({ id: b.id, on: true }))
};

// src/lib/info.ts
var PAGES = [
  { id: "shipping", path: "/shipping", title: "\u0627\u0644\u062A\u0648\u0635\u064A\u0644 \u0648\u0627\u0644\u062F\u0641\u0639", group: "help" },
  { id: "returns", path: "/returns", title: "\u0627\u0644\u0627\u0633\u062A\u0628\u062F\u0627\u0644 \u0648\u0627\u0644\u0625\u0631\u062C\u0627\u0639", group: "help" },
  { id: "faq", path: "/faq", title: "\u0627\u0644\u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0634\u0627\u0626\u0639\u0629", group: "help" },
  { id: "contact", path: "/contact", title: "\u062A\u0648\u0627\u0635\u0644 \u0645\u0639\u0646\u0627", group: "help" },
  { id: "about", path: "/about", title: "\u0645\u0646 \u0646\u062D\u0646", group: "about" },
  { id: "privacy", path: "/privacy", title: "\u0633\u064A\u0627\u0633\u0629 \u0627\u0644\u062E\u0635\u0648\u0635\u064A\u0629", group: "about" },
  { id: "terms", path: "/terms", title: "\u0627\u0644\u0634\u0631\u0648\u0637 \u0648\u0627\u0644\u0623\u062D\u0643\u0627\u0645", group: "about" }
];

// worker/validate.ts
var str = /* @__PURE__ */ __name((v, max) => typeof v === "string" ? v.trim().slice(0, max) : "", "str");
var slug = /* @__PURE__ */ __name((v) => typeof v === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length <= 60 ? v : null, "slug");
var money = /* @__PURE__ */ __name((v) => Number.isInteger(v) && v > 0 && v <= 1e8 ? v : null, "money");
var imageKey = /* @__PURE__ */ __name((v) => typeof v === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length <= 80 ? v : null, "imageKey");
function cleanProduct(input, known) {
  const handle = slug(input.handle);
  if (!handle) return { ok: false, error: "\u0627\u0644\u0631\u0627\u0628\u0637 (handle) \u062D\u0631\u0648\u0641 \u0625\u0646\u0643\u0644\u064A\u0632\u064A\u0629 \u0635\u063A\u064A\u0631\u0629 \u0648\u0623\u0631\u0642\u0627\u0645 \u0648\u0634\u0631\u0637\u0627\u062A \u0641\u0642\u0637" };
  const title = str(input.title, 120);
  if (title.length < 2) return { ok: false, error: "\u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u0627\u0644\u0645\u0646\u062A\u062C" };
  const description = str(input.description, 2e3);
  const category = str(input.category, 60);
  if (!known.categories.has(category)) return { ok: false, error: "\u0627\u062E\u062A\u0631 \u0627\u0644\u0642\u0633\u0645" };
  const brand = input.brand ? str(input.brand, 60) : null;
  if (brand && !known.brands.has(brand)) return { ok: false, error: "\u0627\u0644\u0645\u0627\u0631\u0643\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" };
  if (!Array.isArray(input.variants) || !input.variants.length || input.variants.length > 30) return { ok: false, error: "\u0623\u0636\u0641 \u0646\u0648\u0639 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0645\u0639 \u0627\u0644\u0633\u0639\u0631" };
  const variants = [];
  const seen = /* @__PURE__ */ new Set();
  for (const v of input.variants) {
    const t = str(v?.title, 40);
    const price = money(v?.price);
    if (!t || !price) return { ok: false, error: "\u0643\u0644 \u0646\u0648\u0639 \u064A\u062D\u062A\u0627\u062C \u0627\u0633\u0645 \u0648\u0633\u0639\u0631 \u0635\u062D\u064A\u062D" };
    if (seen.has(t)) return { ok: false, error: `\u0627\u0644\u0646\u0648\u0639 "${t}" \u0645\u0643\u0631\u0631` };
    seen.add(t);
    variants.push({ title: t, price });
  }
  let sale;
  if (input.sale !== void 0 && input.sale !== null && input.sale !== "") {
    const s = money(input.sale);
    if (!s || s >= variants[0].price) return { ok: false, error: "\u0633\u0639\u0631 \u0627\u0644\u062E\u0635\u0645 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0623\u0642\u0644 \u0645\u0646 \u0633\u0639\u0631 \u0627\u0644\u0646\u0648\u0639 \u0627\u0644\u0623\u0648\u0644" };
    sale = s;
  }
  let swatches;
  if (input.swatches && typeof input.swatches === "object") {
    swatches = {};
    for (const [k, c] of Object.entries(input.swatches)) {
      if (seen.has(k) && typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)) swatches[k] = c.toLowerCase();
    }
    if (!Object.keys(swatches).length) swatches = void 0;
  }
  if (!Array.isArray(input.images) || !input.images.length) return { ok: false, error: "\u0623\u0636\u0641 \u0635\u0648\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644" };
  const images = input.images.map(imageKey);
  if (images.some((i) => !i) || images.length > 10) return { ok: false, error: "\u0635\u0648\u0631 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629" };
  const product = { handle, title, description, category, brand, variants, images };
  if (sale) product.sale = sale;
  if (swatches) product.swatches = swatches;
  if (input.new === true) product.new = true;
  const usage = str(input.usage, 1500);
  if (usage) product.usage = usage;
  if (input.rating !== void 0 && input.rating !== null && input.rating !== "") {
    const rating = Math.round(Number(input.rating) * 10) / 10;
    const reviews = Number(input.reviews);
    if (!(rating >= 1 && rating <= 5)) return { ok: false, error: "\u0627\u0644\u062A\u0642\u064A\u064A\u0645 \u0645\u0646 1 \u0625\u0644\u0649 5" };
    if (!Number.isInteger(reviews) || reviews < 1 || reviews > 1e6) return { ok: false, error: "\u0627\u0643\u062A\u0628 \u0639\u062F\u062F \u0627\u0644\u062A\u0642\u064A\u064A\u0645\u0627\u062A \u0645\u0639 \u0627\u0644\u062A\u0642\u064A\u064A\u0645" };
    product.rating = rating;
    product.reviews = reviews;
  }
  return { ok: true, value: product };
}
__name(cleanProduct, "cleanProduct");
function cleanCategories(v) {
  if (!Array.isArray(v) || !v.length || v.length > 40) return { ok: false, error: "\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0623\u0642\u0633\u0627\u0645 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629" };
  const out = [];
  for (const c of v) {
    const s = slug(c?.slug);
    const title = str(c?.title, 60);
    if (!s || !title) return { ok: false, error: "\u0643\u0644 \u0642\u0633\u0645 \u064A\u062D\u062A\u0627\u062C \u0631\u0627\u0628\u0637 \u0648\u0627\u0633\u0645" };
    if (out.some((x) => x.slug === s)) return { ok: false, error: `\u0627\u0644\u0642\u0633\u0645 ${s} \u0645\u0643\u0631\u0631` };
    out.push({ slug: s, title });
  }
  return { ok: true, value: out };
}
__name(cleanCategories, "cleanCategories");
function cleanBrands(v) {
  if (!Array.isArray(v) || v.length > 200) return { ok: false, error: "\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0645\u0627\u0631\u0643\u0627\u062A \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629" };
  const out = [];
  for (const b of v) {
    const h = slug(b?.handle);
    const title = str(b?.title, 60);
    if (!h || !title) return { ok: false, error: "\u0643\u0644 \u0645\u0627\u0631\u0643\u0629 \u062A\u062D\u062A\u0627\u062C \u0631\u0627\u0628\u0637 \u0648\u0627\u0633\u0645" };
    if (out.some((x) => x.handle === h)) return { ok: false, error: `\u0627\u0644\u0645\u0627\u0631\u0643\u0629 ${h} \u0645\u0643\u0631\u0631\u0629` };
    out.push({ handle: h, title, origin: str(b?.origin, 60) });
  }
  return { ok: true, value: out };
}
__name(cleanBrands, "cleanBrands");
function cleanBanners(v) {
  if (!Array.isArray(v) || v.length > 10) return { ok: false, error: "\u0627\u0644\u0628\u0627\u0646\u0631\u0627\u062A \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629" };
  const out = [];
  for (const b of v) {
    const image2 = imageKey(b?.image);
    const link = str(b?.link, 200);
    if (!image2) return { ok: false, error: "\u0643\u0644 \u0628\u0627\u0646\u0631 \u064A\u062D\u062A\u0627\u062C \u0635\u0648\u0631\u0629" };
    if (link && !link.startsWith("/")) return { ok: false, error: "\u0631\u0627\u0628\u0637 \u0627\u0644\u0628\u0627\u0646\u0631 \u0644\u0627\u0632\u0645 \u064A\u0628\u062F\u0623 \u0628\u0640 /" };
    out.push({ image: image2, title: str(b?.title, 80), subtitle: str(b?.subtitle, 120), link: link || "/" });
  }
  return { ok: true, value: out };
}
__name(cleanBanners, "cleanBanners");
var days = /* @__PURE__ */ __name((v) => typeof v === "string" && /^\d{1,2}(-\d{1,2})?$/.test(v.trim()) ? v.trim() : null, "days");
function cleanSettings(v) {
  const s = v ?? {};
  const baghdad = s.delivery?.baghdad === 0 ? 0 : money(s.delivery?.baghdad);
  const other = s.delivery?.other === 0 ? 0 : money(s.delivery?.other);
  const free = money(s.freeDeliveryOver);
  if (baghdad === null || other === null || !free) return { ok: false, error: "\u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u062A\u0648\u0635\u064A\u0644 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629" };
  const value = { delivery: { baghdad, other }, freeDeliveryOver: free };
  if (s.deliveryDays) {
    const b = days(s.deliveryDays.baghdad);
    const o = days(s.deliveryDays.other);
    if (!b || !o) return { ok: false, error: "\u0645\u062F\u0629 \u0627\u0644\u062A\u0648\u0635\u064A\u0644 \u062A\u064F\u0643\u062A\u0628 \u0623\u0631\u0642\u0627\u0645 \u0645\u062B\u0644 1-2" };
    value.deliveryDays = { baghdad: b, other: o };
  }
  if (s.saleEndsAt !== void 0 && s.saleEndsAt !== null && s.saleEndsAt !== "") {
    const t = Number(s.saleEndsAt);
    if (!Number.isInteger(t) || t < 16e11 || t > 4e12) return { ok: false, error: "\u062A\u0627\u0631\u064A\u062E \u0646\u0647\u0627\u064A\u0629 \u0627\u0644\u0639\u0631\u0648\u0636 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D" };
    value.saleEndsAt = t;
  }
  return { ok: true, value };
}
__name(cleanSettings, "cleanSettings");
var color = /* @__PURE__ */ __name((v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null, "color");
var oneOf = /* @__PURE__ */ __name((v, list) => list.includes(v) ? v : null, "oneOf");
function cleanLook(v) {
  const l = v ?? {};
  const name = str(l.name, 24);
  const nameAr = str(l.nameAr, 40);
  if (!name || !nameAr) return { ok: false, error: "\u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u0627\u0644\u0645\u062A\u062C\u0631 \u0628\u0627\u0644\u062D\u0631\u0648\u0641 \u0627\u0644\u0644\u0627\u062A\u064A\u0646\u064A\u0629 \u0648\u0627\u0644\u0639\u0631\u0628\u064A\u0629" };
  const accent = color(l.accent);
  const accent2 = color(l.accent2);
  if (!accent || !accent2) return { ok: false, error: "\u0627\u0644\u0623\u0644\u0648\u0627\u0646 \u062A\u064F\u0643\u062A\u0628 \u0645\u062B\u0644 #e8336d" };
  const buttons = oneOf(l.buttons, ["dark", "accent", "gradient"]);
  const radius = oneOf(l.radius, ["sharp", "soft", "round"]);
  const icons = oneOf(l.icons, ["thin", "regular", "bold"]);
  const indicator = oneOf(l.indicator, ["pill", "filled", "line"]);
  const mode = oneOf(l.mode, ["light", "dark", "auto"]);
  if (!buttons || !radius || !icons || !indicator || !mode) return { ok: false, error: "\u0627\u062E\u062A\u064A\u0627\u0631\u0627\u062A \u0627\u0644\u0634\u0643\u0644 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629" };
  if (!Array.isArray(l.home)) return { ok: false, error: "\u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0635\u0641\u062D\u0629 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D" };
  const ids = HOME_BLOCKS.map((b) => b.id);
  const home = [];
  for (const h of l.home) {
    const id = oneOf(h?.id, ids);
    if (!id || home.some((x) => x.id === id)) return { ok: false, error: "\u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0635\u0641\u062D\u0629 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D" };
    home.push({ id, on: h.on !== false });
  }
  return { ok: true, value: { name, nameAr, tagline: str(l.tagline, 160), accent, accent2, buttons, radius, icons, indicator, mode, tints: l.tints !== false, home } };
}
__name(cleanLook, "cleanLook");
function cleanInfo(v) {
  const i = v ?? {};
  const phoneOf = /* @__PURE__ */ __name((x, label) => {
    const t = str(x, 30);
    if (!t) return { ok: true, value: "" };
    const p = normalizePhone(t);
    return p ? { ok: true, value: p } : { ok: false, error: `\u0631\u0642\u0645 ${label} \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0639\u0631\u0627\u0642\u064A \u0645\u062B\u0644 07701234567` };
  }, "phoneOf");
  const phone = phoneOf(i.phone, "\u0627\u0644\u0647\u0627\u062A\u0641");
  if (!phone.ok) return phone;
  const whatsapp = phoneOf(i.whatsapp, "\u0627\u0644\u0648\u0627\u062A\u0633\u0627\u0628");
  if (!whatsapp.ok) return whatsapp;
  const email = str(i.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "\u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u063A\u064A\u0631 \u0635\u062D\u064A\u062D" };
  const social = {};
  for (const k of ["instagram", "facebook", "tiktok", "telegram"]) {
    const t = str(i[k], 200);
    if (t && (/\s/.test(t) || /^[a-z]+:/i.test(t) && !/^https:\/\//.test(t))) return { ok: false, error: "\u062D\u0633\u0627\u0628\u0627\u062A \u0627\u0644\u062A\u0648\u0627\u0635\u0644 \u062A\u064F\u0643\u062A\u0628 \u0627\u0633\u0645 \u0645\u0633\u062A\u062E\u062F\u0645 \u0623\u0648 \u0631\u0627\u0628\u0637 \u064A\u0628\u062F\u0623 \u0628\u0640 https://" };
    social[k] = t;
  }
  const pages = {};
  const rawPages = i.pages ?? {};
  for (const p of PAGES) {
    const t = typeof rawPages[p.id] === "string" ? rawPages[p.id].replace(/\r/g, "").trim().slice(0, 12e3) : "";
    if (t) pages[p.id] = t;
  }
  return {
    ok: true,
    value: { phone: phone.value, whatsapp: whatsapp.value, email, instagram: social.instagram, facebook: social.facebook, tiktok: social.tiktok, telegram: social.telegram, address: str(i.address, 200), hours: str(i.hours, 120), pages }
  };
}
__name(cleanInfo, "cleanInfo");
var ORDER_STATUSES = ["new", "confirmed", "shipped", "delivered", "cancelled"];

// worker/admin.ts
var PAGE = 30;
var orderOut = /* @__PURE__ */ __name((o) => ({ ...o, items: JSON.parse(o.items) }), "orderOut");
async function adminRoutes(req, url, env) {
  const user = await currentUser(req, env);
  if (!isStaff(user)) return fail("\u0647\u0630\u064A \u0627\u0644\u0635\u0641\u062D\u0629 \u0644\u0644\u0625\u062F\u0627\u0631\u0629 \u0641\u0642\u0637", user ? 403 : 401);
  const [, , , section, id] = url.pathname.split("/");
  const m = req.method;
  if (section === "summary" && m === "GET") return summary(env);
  if (section === "orders") {
    if (!id && m === "GET") {
      const status = url.searchParams.get("status");
      const before = Number(url.searchParams.get("before") ?? 0) || Date.now() + 1;
      const q = url.searchParams.get("q")?.trim();
      const phone = q ? normalizePhone(q) : null;
      let sql = "SELECT * FROM orders WHERE created_at < ?1";
      const args = [before];
      if (status && ORDER_STATUSES.includes(status)) sql += ` AND status = ?${args.length + 1}`, args.push(status);
      if (phone) sql += ` AND phone = ?${args.length + 1}`, args.push(phone);
      else if (q) sql += ` AND id = ?${args.length + 1}`, args.push(q.toUpperCase());
      const rows = await env.DB.prepare(`${sql} ORDER BY created_at DESC LIMIT ${PAGE}`).bind(...args).all();
      return json({ orders: rows.results.map(orderOut), more: rows.results.length === PAGE });
    }
    if (id && m === "PATCH") {
      const body = await readJson(req);
      if (!body) return fail("\u0637\u0644\u0628 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D");
      const row = await env.DB.prepare("SELECT * FROM orders WHERE id = ?1").bind(id).first();
      if (!row) return fail("\u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F", 404);
      const status = body.status ?? row.status;
      if (!ORDER_STATUSES.includes(status)) return fail("\u062D\u0627\u0644\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629");
      const note = body.admin_note === void 0 ? row.admin_note : text(body.admin_note, 500);
      await env.DB.prepare("UPDATE orders SET status = ?2, admin_note = ?3, updated_at = ?4 WHERE id = ?1").bind(id, status, note, Date.now()).run();
      return json({ order: orderOut({ ...row, status, admin_note: note }) });
    }
  }
  if (section === "catalog" && m === "GET") {
    const [rows, meta, draft] = await Promise.all([
      env.DB.prepare("SELECT data, status, sort, updated_at FROM products ORDER BY sort, handle").all(),
      env.DB.prepare("SELECT key, value FROM store WHERE key IN ('published_version', 'dirty')").all(),
      draftCatalog(env)
    ]);
    const m2 = Object.fromEntries(meta.results.map((r) => [r.key, JSON.parse(r.value)]));
    return json({
      settings: draft.settings,
      categories: draft.categories,
      brands: draft.brands,
      banners: draft.banners,
      look: draft.look ?? null,
      info: draft.info ?? null,
      products: rows.results.map((r) => ({ ...JSON.parse(r.data), status: r.status, sort: r.sort, updated_at: r.updated_at })),
      published: m2.published_version ?? null,
      dirty: m2.dirty ?? true
    });
  }
  if (section === "products" && id) {
    if (m === "PUT") {
      const body = await readJson(req);
      if (!body) return fail("\u0637\u0644\u0628 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D");
      const d = await draftCatalog(env);
      const r = cleanProduct({ ...body, handle: id }, { categories: new Set(d.categories.map((c) => c.slug)), brands: new Set(d.brands.map((b) => b.handle)) });
      if (!r.ok) return fail(r.error);
      const status = body.status === "draft" ? "draft" : "active";
      const sort = Number.isInteger(body.sort) ? body.sort : 0;
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO products (handle, data, status, sort, updated_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(handle) DO UPDATE SET data = excluded.data, status = excluded.status, sort = excluded.sort, updated_at = excluded.updated_at"
        ).bind(id, JSON.stringify(r.value), status, sort, Date.now()),
        store.set(env, "dirty", true)
      ]);
      return json({ product: { ...r.value, status, sort } });
    }
    if (m === "DELETE") {
      await env.DB.batch([env.DB.prepare("DELETE FROM products WHERE handle = ?1").bind(id), store.set(env, "dirty", true)]);
      return json({ ok: true });
    }
  }
  if (section === "store" && m === "PUT") {
    const body = await readJson(req);
    if (!body) return fail("\u0637\u0644\u0628 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D");
    const stmts = [];
    const checks = { categories: cleanCategories, brands: cleanBrands, banners: cleanBanners, settings: cleanSettings, look: cleanLook, info: cleanInfo };
    for (const key of Object.keys(checks)) {
      if (body[key] === void 0) continue;
      const r = checks[key](body[key]);
      if (!r.ok) return fail(r.error);
      stmts.push(store.set(env, key, r.value));
    }
    if (body.categories !== void 0) {
      const slugs = new Set(body.categories.map((c) => c.slug));
      const used = await env.DB.prepare("SELECT DISTINCT json_extract(data, '$.category') AS c FROM products").all();
      const lost = used.results.map((r) => r.c).filter((c) => !slugs.has(c));
      if (lost.length) return fail(`\u0627\u0644\u0642\u0633\u0645 \u0645\u0633\u062A\u062E\u062F\u0645 \u0628\u0645\u0646\u062A\u062C\u0627\u062A: ${lost.join("\u060C ")}`);
    }
    if (body.brands !== void 0) {
      const handles = new Set(body.brands.map((b) => b.handle));
      const used = await env.DB.prepare("SELECT DISTINCT json_extract(data, '$.brand') AS b FROM products WHERE json_extract(data, '$.brand') IS NOT NULL").all();
      const lost = used.results.map((r) => r.b).filter((b) => !handles.has(b));
      if (lost.length) return fail(`\u0627\u0644\u0645\u0627\u0631\u0643\u0629 \u0645\u0633\u062A\u062E\u062F\u0645\u0629 \u0628\u0645\u0646\u062A\u062C\u0627\u062A: ${lost.join("\u060C ")}`);
    }
    if (!stmts.length) return fail("\u0645\u0627\u0643\u0648 \u0634\u064A \u0644\u0644\u062D\u0641\u0638");
    await env.DB.batch([...stmts, store.set(env, "dirty", true)]);
    return json({ ok: true });
  }
  if (section === "images" && id && m === "PUT") {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*-(400|800|1600)\.webp$/.test(id)) return fail("\u0627\u0633\u0645 \u0635\u0648\u0631\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D");
    if (Number(req.headers.get("content-length") ?? 0) > 2e6) return fail("\u0627\u0644\u0635\u0648\u0631\u0629 \u0643\u0628\u064A\u0631\u0629", 413);
    const bytes = new Uint8Array(await req.arrayBuffer());
    const isWebp = bytes.length > 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
    if (!isWebp || bytes.length > 2e6) return fail("\u0627\u0644\u0635\u0648\u0631\u0629 \u0644\u0627\u0632\u0645 \u062A\u0643\u0648\u0646 WebP");
    await env.MEDIA.put(id, bytes, { httpMetadata: { contentType: "image/webp", cacheControl: "public, max-age=31536000, immutable" } });
    return json({ key: id }, 201);
  }
  if (section === "publish" && m === "POST") {
    const d = await draftCatalog(env);
    if (!d.products.length) return fail("\u0645\u0627\u0643\u0648 \u0645\u0646\u062A\u062C\u0627\u062A \u0645\u0646\u0634\u0648\u0631\u0629");
    return json(await publish(env, url.origin));
  }
  if (section === "staff") return staff(req, url, env, user, id);
  return fail("\u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F", 404);
}
__name(adminRoutes, "adminRoutes");
async function summary(env) {
  const DAY3 = 864e5;
  const H3 = 3 * 36e5;
  const today = Math.floor((Date.now() + H3) / DAY3);
  const since = (today - 13) * DAY3 - H3;
  const weekStart = (today - 6) * DAY3 - H3;
  const [byStatus, perDay, cancelled, top] = await Promise.all([
    env.DB.prepare("SELECT status, COUNT(*) AS n FROM orders GROUP BY status").all(),
    env.DB.prepare(
      "SELECT CAST((created_at + ?2) / 86400000 AS INTEGER) AS d, COUNT(*) AS orders, COALESCE(SUM(total), 0) AS sales FROM orders WHERE created_at >= ?1 AND status != 'cancelled' GROUP BY d"
    ).bind(since, H3).all(),
    env.DB.prepare("SELECT SUM(created_at >= ?2) AS week, SUM(created_at < ?2) AS prev FROM orders WHERE created_at >= ?1 AND status = 'cancelled'").bind(since, weekStart).first(),
    topSold(env, weekStart, 5)
  ]);
  const found = new Map(perDay.results.map((r) => [Number(r.d), r]));
  const all = Array.from({ length: 14 }, (_, i) => {
    const d = today - 13 + i;
    return { day: d * DAY3, orders: found.get(d)?.orders ?? 0, sales: found.get(d)?.sales ?? 0 };
  });
  const sum = /* @__PURE__ */ __name((list) => ({ orders: list.reduce((n, d) => n + d.orders, 0), sales: list.reduce((n, d) => n + d.sales, 0) }), "sum");
  const days2 = all.slice(7);
  const week = { ...sum(days2), today: days2[6].orders, yesterday: days2[5].orders };
  return json({
    byStatus: Object.fromEntries(byStatus.results.map((r) => [r.status, r.n])),
    week,
    prev: sum(all.slice(0, 7)),
    cancelled: { week: Number(cancelled?.week ?? 0), prev: Number(cancelled?.prev ?? 0) },
    top,
    days: days2
  });
}
__name(summary, "summary");
async function staff(req, url, env, user, id) {
  if (req.method === "GET") {
    const rows = await env.DB.prepare("SELECT id, name, phone, role FROM users WHERE role IN ('admin', 'owner') ORDER BY role DESC, name").all();
    return json({ staff: rows.results });
  }
  if (user.role !== "owner") return fail("\u0647\u0630\u0627 \u0627\u0644\u0625\u062C\u0631\u0627\u0621 \u0644\u0644\u0645\u0627\u0644\u0643 \u0641\u0642\u0637", 403);
  if (req.method === "POST" && !id) {
    const body = await readJson(req);
    const phone = body?.phone ? normalizePhone(body.phone) : null;
    if (!phone) return fail("\u0631\u0642\u0645 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D");
    const r = await env.DB.prepare("UPDATE users SET role = 'admin', session_version = session_version + 1 WHERE phone = ?1 AND role = 'customer'").bind(phone).run();
    if (!r.meta.changes) return fail("\u0645\u0627\u0643\u0648 \u062D\u0633\u0627\u0628 \u0632\u0628\u0648\u0646 \u0628\u0647\u0630\u0627 \u0627\u0644\u0631\u0642\u0645. \u062E\u0644\u0651\u064A\u0647 \u064A\u0633\u062C\u0651\u0644 \u0628\u0627\u0644\u0645\u062A\u062C\u0631 \u0623\u0648\u0644\u0627\u064B.", 404);
    return json({ ok: true });
  }
  if (req.method === "DELETE" && id) {
    const r = await env.DB.prepare("UPDATE users SET role = 'customer', session_version = session_version + 1 WHERE id = ?1 AND role = 'admin'").bind(Number(id)).run();
    if (!r.meta.changes) return fail("\u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F", 404);
    return json({ ok: true });
  }
  return fail("\u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F", 404);
}
__name(staff, "staff");

// worker/bots.ts
var AUTOMATION = /bot|crawl|spider|scrap|slurp|python|curl|wget|httpclient|okhttp|java\/|go-http|axios|node-fetch|undici|headless|phantom|selenium|puppeteer|playwright/i;
function isAutomated(ua) {
  if (!ua || ua.length < 20) return true;
  if (AUTOMATION.test(ua)) return true;
  return !/mozilla\/5\.0/i.test(ua);
}
__name(isAutomated, "isAutomated");

// worker/order.ts
var text2 = /* @__PURE__ */ __name((v, max) => typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "", "text");
function parseOrder(body) {
  const name = text2(body.name, 80);
  const phone = typeof body.phone === "string" ? normalizePhone(body.phone) : null;
  const province = text2(body.province, 30);
  const address = text2(body.address, 300);
  const note = text2(body.note, 300);
  if (name.length < 2) return { ok: false, error: "\u0627\u0643\u062A\u0628\u064A \u0627\u0644\u0627\u0633\u0645" };
  if (!phone) return { ok: false, error: "\u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062A\u0641 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D" };
  if (!PROVINCES.includes(province)) return { ok: false, error: "\u0627\u062E\u062A\u0627\u0631\u064A \u0627\u0644\u0645\u062D\u0627\u0641\u0638\u0629" };
  if (address.length < 4) return { ok: false, error: "\u0627\u0643\u062A\u0628\u064A \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0628\u0627\u0644\u062A\u0641\u0635\u064A\u0644" };
  if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 30) return { ok: false, error: "\u0627\u0644\u0633\u0644\u0629 \u0641\u0627\u0631\u063A\u0629" };
  const lines = [];
  for (const l of body.lines) {
    const qty = Number(l?.qty);
    if (typeof l?.handle !== "string" || typeof l?.variant !== "string" || !Number.isInteger(qty) || qty < 1 || qty > 20) return { ok: false, error: "\u0627\u0644\u0633\u0644\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629" };
    lines.push({ handle: l.handle, variant: l.variant, qty });
  }
  return { ok: true, order: { name, phone, province, address, note, lines } };
}
__name(parseOrder, "parseOrder");

// worker/index.ts
var index_default = {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const path = url.pathname;
    if (path.startsWith("/img/")) return image(req, url, env, ctx);
    if (path.startsWith("/data/")) return serveData(req, url, env, ctx);
    if (!path.startsWith("/api/")) return env.ASSETS.fetch(req);
    if (isAutomated(req.headers.get("user-agent"))) return fail("\u0627\u0644\u0637\u0644\u0628 \u0645\u0631\u0641\u0648\u0636", 403);
    if (req.method !== "GET" && !sameOrigin(req, url)) return fail("\u0627\u0644\u0637\u0644\u0628 \u0645\u0631\u0641\u0648\u0636", 403);
    try {
      if (path.startsWith("/api/admin/")) return await adminRoutes(req, url, env);
      if (path === "/api/orders" && req.method === "POST") return await placeOrder(req, url, env);
      if (path === "/api/me/orders" && req.method === "GET") return await myOrders(req, env);
      return await authRoutes(req, url, env) ?? fail("not found", 404);
    } catch (e) {
      console.error(e);
      return fail("\u0635\u0627\u0631 \u062E\u0637\u0623\u060C \u062D\u0627\u0648\u0644\u064A \u0645\u0631\u0629 \u062B\u0627\u0646\u064A\u0629", 500);
    }
  }
};
async function image(req, url, env, ctx) {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response(null, { status: 405 });
  const key = decodeURIComponent(url.pathname.slice(5));
  if (!/^[a-z0-9-]+-\d{3,4}\.webp$/.test(key)) return new Response("not found", { status: 404 });
  const cache = caches.default;
  const cacheKey = new Request(url.origin + url.pathname);
  const hit = await cache.match(cacheKey);
  if (hit) return hit;
  const obj = await env.MEDIA.get(key);
  if (!obj) return new Response("not found", { status: 404, headers: { "cache-control": "public, max-age=300" } });
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("content-type", "image/webp");
  headers.set("etag", obj.httpEtag);
  headers.set("cache-control", "public, max-age=31536000, immutable");
  const res = new Response(obj.body, { headers });
  ctx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}
__name(image, "image");
var orderId = /* @__PURE__ */ __name(() => {
  const t = Date.now().toString(36).toUpperCase().slice(-5);
  const r = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(4, "0").slice(0, 4);
  return `SP-${t}${r}`;
}, "orderId");
async function placeOrder(req, url, env) {
  const body = await readJson(req, 16e3);
  if (!body) return fail("\u0637\u0644\u0628 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D");
  const parsed = parseOrder(body);
  if (!parsed.ok) return fail(parsed.error);
  const o = parsed.order;
  const catalog = await liveCatalog(env, url.origin);
  const t = totals(catalog, o.lines, o.province);
  if (t.missing.length || !t.lines.length) return fail("\u0628\u0639\u0636 \u0627\u0644\u0645\u0646\u062A\u062C\u0627\u062A \u062A\u063A\u064A\u0651\u0631\u062A. \u062D\u062F\u0651\u062B\u064A \u0627\u0644\u0635\u0641\u062D\u0629 \u0648\u0631\u0627\u062C\u0639\u064A \u0627\u0644\u0633\u0644\u0629.", 409);
  const now = Date.now();
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE phone = ?1 AND created_at > ?2").bind(o.phone, now - 10 * 6e4).first();
  if ((recent?.n ?? 0) >= 3) return fail("\u0648\u0635\u0644\u062A\u0646\u0627 \u0637\u0644\u0628\u0627\u062A \u0643\u062B\u064A\u0631\u0629 \u0645\u0646 \u0647\u0630\u0627 \u0627\u0644\u0631\u0642\u0645. \u0627\u0646\u062A\u0638\u0631\u064A \u0634\u0648\u064A\u0629 \u0623\u0648 \u0631\u0627\u0633\u0644\u064A\u0646\u0627.", 429);
  const user = await currentUser(req, env);
  const id = orderId();
  const items = t.lines.map((l) => ({ handle: l.handle, title: l.product.title, variant: l.variant, qty: l.qty, unit: l.unit, image: l.product.images[0] }));
  await env.DB.prepare(
    "INSERT INTO orders (id, created_at, status, name, phone, province, address, note, items, subtotal, delivery, total, catalog_version, user_id) VALUES (?1, ?2, 'new', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)"
  ).bind(id, now, o.name, o.phone, o.province, o.address, o.note, JSON.stringify(items), t.subtotal, t.delivery, t.total, catalog.version, user?.id ?? null).run();
  return json({ id, total: t.total }, 201);
}
__name(placeOrder, "placeOrder");
async function myOrders(req, env) {
  const user = await currentUser(req, env);
  if (!user) return fail("\u0633\u062C\u0651\u0644\u064A \u062F\u062E\u0648\u0644 \u0623\u0648\u0644\u0627\u064B", 401);
  const rows = await env.DB.prepare("SELECT id, created_at, status, items, subtotal, delivery, total, province FROM orders WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 50").bind(user.id).all();
  return json({ orders: rows.results.map((r) => ({ ...r, items: JSON.parse(r.items) })) });
}
__name(myOrders, "myOrders");
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
