import { defineConfig } from "@playwright/test"

/**
 * End-to-end tests of the customer and admin apps (their web builds) against a
 * running backend with the demo catalog. Start the backend first (CI does it,
 * see .github/workflows/ci.yml), then: npm run e2e
 *   E2E_BACKEND_URL   backend address (default http://localhost:9000)
 *   E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD   an admin of the default store
 */
export default defineConfig({
  testDir: ".",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "../e2e-report" }]] : "list",
  use: {
    baseURL: "http://localhost:8099",
    viewport: { width: 390, height: 844 },
    trace: process.env.CI ? "retain-on-failure" : "off",
    screenshot: "only-on-failure",
  },
  webServer: {
    // the web build is made by `npm run e2e:build`
    command: "node ../web/server.js ../dist-e2e",
    env: { PORT: "8099" },
    url: "http://localhost:8099/healthz",
    reuseExistingServer: !process.env.CI,
  },
})
