import { defineConfig, devices } from "@playwright/test";

import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local", quiet: true });
// Target: E2E_BASE_URL, else APP_URL (the running app), else a local next start on PORT/3100.
const baseURL =
  process.env.E2E_BASE_URL ?? process.env.APP_URL ?? `http://localhost:${process.env.PORT ?? 3100}`;
const PORT = Number(new URL(baseURL).port || 3100);

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure", locale: "en-IE", timezoneId: "Europe/Dublin" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx next start -p ${PORT}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: { E2E: "true" },
      },
});
