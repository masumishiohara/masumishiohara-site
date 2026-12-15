import { defineConfig, devices } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const directory = process.env.CMS_TEST_DIR ??= mkdtempSync(join(tmpdir(), "owner-test-"));
const secret = "8".repeat(64); // Synthetic TEST key: never a deployed credential.
export default defineConfig({
  testDir: "./tests",
  testMatch: /owner_local_gateway\.spec\.mjs/,
  timeout: 75_000,
  expect: { timeout: 20_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [
    ["list"], ["html", { open: "never", outputFolder: "owner-local-playwright-report" }],
  ] : "list",
  use: {
    baseURL: "http://127.0.0.1:3025",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [{name:"chromium",use:{...devices["Desktop Chrome"]}}],
  webServer: {
    command: "npm run dev -- -p 3025 -H 127.0.0.1",
    url: "http://127.0.0.1:3025/",
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1",
      CMS_LOCAL_SESSION_DIR: directory,
      CMS_LOCAL_OWNER_MODE: "github-cli-verified",
      CMS_LOCAL_OWNER_GITHUB_ID: "284662536",
      CMS_LOCAL_OWNER_SECRET: "9".repeat(64),
      CMS_LOCAL_GRANT_HASH: createHash("sha256").update(secret).digest("hex"),
      CMS_LOCAL_OWNER_PORT: "3025",
      CMS_LOCAL_BOOT_ORIGIN: "http://127.0.0.1:39999",
      CMS_SANITY_RELEASE_WRITES: "disabled",
      CMS_SITE_RELEASE_SOURCE: "static",
      NEXT_PUBLIC_CMS_SANITY_DIRECT_ASSETS: "disabled",
      VERCEL: "", VERCEL_ENV: "",
    },
  },
});
