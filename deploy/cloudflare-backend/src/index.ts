import { Container, getContainer } from "@cloudflare/containers"

/**
 * The Medusa server (API + admin dashboard) running in a Cloudflare Container.
 * Containers have no persistent disk, so uploaded images must go to R2
 * (S3_* settings) and the database is external (Supabase / Neon).
 *
 * Secrets (npx wrangler secret put <NAME>):
 *   DATABASE_URL, REDIS_URL (e.g. Upstash, rediss://...), JWT_SECRET, COOKIE_SECRET,
 *   ADMIN_EMAIL, ADMIN_PASSWORD, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY,
 *   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (optional), TELEGRAM_BOT_TOKEN (optional)
 * Plain settings (wrangler.jsonc "vars" or the dashboard):
 *   BACKEND_PUBLIC_URL, STORE_CORS, ADMIN_CORS, AUTH_CORS, WEB_APP_URLS,
 *   S3_BUCKET, S3_ENDPOINT, S3_FILE_URL, MOBILE_GITHUB_REPO
 */
const PASS = [
  "NODE_ENV", "RUN_RELEASE_ON_START", "SEED_DEMO", "DATABASE_URL", "REDIS_URL", "JWT_SECRET", "COOKIE_SECRET",
  "ADMIN_EMAIL", "ADMIN_PASSWORD", "PLATFORM_ADMIN_EMAILS", "BACKEND_PUBLIC_URL", "STORE_CORS", "ADMIN_CORS", "AUTH_CORS",
  "WEB_APP_URLS", "S3_BUCKET", "S3_ENDPOINT", "S3_FILE_URL", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "S3_REGION",
  "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "TELEGRAM_BOT_TOKEN", "TELEGRAM_ADMIN_CHAT_ID", "TELEGRAM_WEBHOOK_SECRET",
  "MOBILE_GITHUB_REPO", "STORE_BRAND_NAME",
] as const

type Env = Record<(typeof PASS)[number], string | undefined> & { MEDUSA: DurableObjectNamespace<MedusaServer> }

export class MedusaServer extends Container<Env> {
  defaultPort = 9000
  // keep the server warm for a day after the last request (Medusa takes ~30s to start)
  sleepAfter = "24h"

  constructor(ctx: DurableObjectState<{}>, env: Env) {
    super(ctx, env)
    const vars: Record<string, string> = { PORT: "9000" }
    for (const k of PASS) if (env[k]) vars[k] = env[k] as string
    this.envVars = vars
  }
}

/** One server instance for the whole platform (all stores share it). */
const server = (env: Env) => getContainer(env.MEDUSA, "main")

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return server(env).fetch(request)
  },
  async scheduled(_event: ScheduledController, env: Env): Promise<void> {
    await server(env).fetch(new Request("http://container/health"))
  },
} satisfies ExportedHandler<Env>
