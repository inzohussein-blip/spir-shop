import { defineConfig, devices } from "@playwright/test"

// Runs against the real Worker + static assets (`wrangler dev`) with a local D1 and R2.
// Build first: `npm run build`.
export default defineConfig({
  testDir: ".",
  timeout: 30_000,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: "http://127.0.0.1:8788", locale: "ar-IQ", trace: "off" },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: {
    // Local D1 with the demo catalog, and a one-time owner setup code for the admin tests.
    command: `npm run db:local && wrangler d1 execute spir-shop --local --command "INSERT OR REPLACE INTO store (key, value) VALUES ('setup_code', '\\"e2e-setup\\"')" && wrangler dev --port 8788 --ip 127.0.0.1`,
    cwd: "..",
    url: "http://127.0.0.1:8788/data/version.json",
    reuseExistingServer: true,
    timeout: 120_000,
    env: { WRANGLER_SEND_METRICS: "false" },
  },
})
