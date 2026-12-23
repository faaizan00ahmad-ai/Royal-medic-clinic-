import { defineConfig, devices } from "@playwright/test";

/**
 * LIVE-MODE E2E (DEMO_MODE off, production checks on): run after `node scripts/vercel-build.mjs`
 * with VERCEL_ENV=production and APP_URL=https://live.test:3443 (see the live-mode CI job).
 * The browser reaches the app through tests/e2e-live/https-proxy.mjs, like Vercel's HTTPS edge.
 */
const baseURL = "https://live.test:3443";

export default defineConfig({
  testDir: "tests/e2e-live",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never", outputFolder: "playwright-report-live" }]]
    : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    ignoreHTTPSErrors: true,
    locale: "en-IE",
    timezoneId: "Europe/Dublin",
    trace: "retain-on-failure",
    launchOptions: { args: ["--host-resolver-rules=MAP live.test 127.0.0.1"] },
  },
  webServer: [
    {
      command: "npx next start -p 3200",
      url: "http://127.0.0.1:3200/api/health",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: "node tests/e2e-live/https-proxy.mjs",
      port: 3443,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
});
