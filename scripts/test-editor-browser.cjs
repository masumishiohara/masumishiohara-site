// Browser-only smoke test of the local, isolated visual editor.
// Runs against a localhost Next dev server; no production publishing or OAuth secrets.
const { chromium } = require("playwright");
const { resolve } = require("node:path");
const { mkdirSync } = require("node:fs");
const assert = require("node:assert/strict");

const origin = "http://127.0.0.1:3000";
const folder = resolve("artifacts/browser-debug");
const artwork = resolve("public/gallery/black-ground-botanical-works/002.jpg");
const timeout = 90000;
const log = (...args) => console.log("[editor-debug]", ...args);

(async function run() {
  mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({
      viewport: { width: 1600, height: 950 },
      acceptDownloads: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(timeout);
    page.on("pageerror", (err) => console.error("[browser-error]", err.message));

    log("Opening isolated local editor");
    await page.goto(origin + "/ja/kanri-demo/visual", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "画像管理室" }).waitFor();
    await page.locator("iframe").first().waitFor();
    await page.getByRole("button", { name: "スマートフォン" }).click();
    await page.getByText("390 × 844 px").waitFor();
    await page.getByRole("button", { name: "メイン作品" }).click();
    await page.screenshot({ path: folder + "/01-mobile-before.png", fullPage: true });
    log("Mobile preview and jump passed");

    // On first visit no artwork is selected. Select the existing hero before upload.
    await page.getByRole("button", { name: "洋梨を選択" }).click();
    await page.locator('input[type="file"][accept="image/jpeg,image/png,image/webp"]').setInputFiles(artwork);
    await page.getByRole("spinbutton", { name: "拡大率（%）" }).waitFor();
    await page.getByRole("spinbutton", { name: "拡大率（%）" }).fill("110");
    await page.getByRole("spinbutton", { name: "拡大率（%）" }).press("Tab");
    const save = page.getByRole("button", { name: "下書きを保存する" });
    await save.waitFor();
    await page.waitForFunction(() => {
      const button = [...document.querySelectorAll("button")]
        .find((el) => el.textContent?.trim() === "下書きを保存する");
      return !!button && !button.disabled;
    });
    await save.click();
    await page.getByRole("link", { name: /保存した変更を比較する/ }).waitFor();
    log("Original artwork upload, zoom, and draft save passed");

    await page.getByRole("link", { name: /保存した変更を比較する/ }).click();
    await page.getByRole("heading", { name: "変更前後の比較" }).waitFor();
    await page.getByText("変更前", { exact: true }).waitFor();
    await page.getByText("下書き反映後", { exact: true }).waitFor();
    await page.getByRole("button", { name: "メイン作品" }).click();
    await page.screenshot({ path: folder + "/02-comparison-pc.png", fullPage: true });
    log("Full-page PC comparison passed");

    await page.getByRole("button", { name: "スマートフォン" }).click();
    await page.getByText("390 × 844 px").waitFor();
    await page.getByRole("button", { name: "メイン作品" }).click();
    await page.screenshot({ path: folder + "/03-comparison-mobile.png", fullPage: true });
    log("Full-page mobile comparison passed");

    const images = await page.locator("iframe").count();
    assert.equal(images, 2, "Comparison must have before/after iframes");
    log("PASS: no manual clicking or production changes were required");
    await context.close();
  } catch (err) {
    log("FAILED:", err.message);
    throw err;
  } finally {
    await browser.close();
  }
})().catch(() => (process.exitCode = 1));
