import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: /bulk_manager\.spec\.mjs/,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://127.0.0.1:3005",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev -- -p 3005",
    url: "http://127.0.0.1:3005/ja/kanri-demo/bulk",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1" },
  },
});
