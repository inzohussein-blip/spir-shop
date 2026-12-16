import { loadEnv, defineConfig, Modules, ContainerRegistrationKeys } from '@medusajs/framework/utils'

loadEnv(process.env.NODE_ENV || 'development', process.cwd())

const DATABASE_URL = process.env.DATABASE_URL || ""
// Hosted Postgres (Supabase, Neon...) needs TLS; the local database doesn't
const databaseSsl =
  process.env.DATABASE_SSL === "true" ||
  (process.env.DATABASE_SSL !== "false" && !!DATABASE_URL && !/@(localhost|127\.0\.0\.1|postgres)(:|\/)/.test(DATABASE_URL) && !/\.railway\.internal/.test(DATABASE_URL))

// Customer sign-in with Google (Google Cloud console > Credentials > OAuth client "Web application")
const googleAuth = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
const backendPublicUrl = (process.env.BACKEND_PUBLIC_URL || "http://localhost:9000").replace(/\/$/, "")

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: DATABASE_URL,
    ...(databaseSsl ? { databaseDriverOptions: { connection: { ssl: { rejectUnauthorized: false } } } } : {}),
    // Redis is used for sessions/events in production when REDIS_URL is set
    redisUrl: process.env.REDIS_URL,
    http: {
      storeCors: process.env.STORE_CORS!,
      adminCors: process.env.ADMIN_CORS!,
      authCors: process.env.AUTH_CORS!,
      jwtSecret: process.env.JWT_SECRET,
      cookieSecret: process.env.COOKIE_SECRET,
      // admins sign in with email + password; customers also with Google
      authMethodsPerActor: { user: ["emailpass"], customer: googleAuth ? ["emailpass", "google"] : ["emailpass"] },
    }
  },
  admin: {
    // Public address of the server, used by the admin dashboard in production
    backendUrl: process.env.BACKEND_PUBLIC_URL || "/",
  },
  modules: [
    // Production: events, workflows and locks go through Redis (survive restarts, safe with several instances)
    ...(process.env.REDIS_URL
      ? [
          { resolve: "@medusajs/medusa/event-bus-redis", options: { redisUrl: process.env.REDIS_URL } },
          { resolve: "@medusajs/medusa/workflow-engine-redis", options: { redis: { redisUrl: process.env.REDIS_URL } } },
          {
            resolve: "@medusajs/medusa/locking",
            options: { providers: [{ resolve: "@medusajs/medusa/locking-redis", id: "locking-redis", is_default: true, options: { redisUrl: process.env.REDIS_URL } }] },
          },
        ]
      : []),
    // App builder (server-driven UI), stories and push notifications
    { resolve: "./src/modules/app_content" },
    // Uploaded files (product images, stories, APKs).
    //  - S3_BUCKET set: Cloudflare R2 / Amazon S3 (needed on hosts without a persistent disk)
    //  - otherwise the server's disk; FILE_BACKEND_URL = public address + /static
    {
      resolve: "@medusajs/medusa/file",
      options: {
        providers: [
          process.env.S3_BUCKET
            ? {
                resolve: "@medusajs/medusa/file-s3",
                id: "s3",
                options: {
                  file_url: process.env.S3_FILE_URL,
                  access_key_id: process.env.S3_ACCESS_KEY_ID,
                  secret_access_key: process.env.S3_SECRET_ACCESS_KEY,
                  region: process.env.S3_REGION || "auto",
                  bucket: process.env.S3_BUCKET,
                  endpoint: process.env.S3_ENDPOINT,
                  prefix: process.env.S3_PREFIX,
                  additional_client_config: { forcePathStyle: true },
                },
              }
            : {
                resolve: "@medusajs/medusa/file-local",
                id: "local",
                options: { backend_url: process.env.FILE_BACKEND_URL || "http://localhost:9000/static" },
              },
        ],
      },
    },
    // Sign-in methods
    {
      resolve: "@medusajs/medusa/auth",
      dependencies: [Modules.CACHE, ContainerRegistrationKeys.LOGGER],
      options: {
        providers: [
          { resolve: "@medusajs/medusa/auth-emailpass", id: "emailpass" },
          ...(googleAuth
            ? [
                {
                  resolve: "@medusajs/medusa/auth-google",
                  id: "google",
                  options: {
                    clientId: process.env.GOOGLE_CLIENT_ID,
                    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
                    // Google sends the customer back here; the server hands the code to the app (see api/mobile/auth)
                    callbackUrl: `${backendPublicUrl}/mobile/auth/google/callback`,
                  },
                },
              ]
            : []),
        ],
      },
    },
  ],
})
