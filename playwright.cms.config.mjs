import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: /cms_stage_browser\.spec\.mjs/,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never", outputFolder: "cms-playwright-report" }]]
    : "list",
  use: {
    baseURL: "http://127.0.0.1:3015",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev -- -p 3015 -H 127.0.0.1",
    url: "http://127.0.0.1:3015/ja/kanri-demo/visual/batch",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1",
      CI: "true", CMS_ISOLATED_QA_MODE: "synthetic-ci" },
  },
});
