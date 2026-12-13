import { test, expect } from "@playwright/test";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAMAAAAECAIAAADETxJQAAAAF0lEQVR4nGP0CHBgYGBgYGBgYoABbCwAIOAA4PvPsj0AAAAASUVORK5CYII=",
  "base64",
);

async function upload(page, count) {
  const files = Array.from({ length: count }, (_, i) => ({
    name: "test-work-" + String(i + 1).padStart(3, "0") + ".png",
    mimeType: "image/png",
    buffer: PNG,
  }));
  await page.locator("input[type=file]").setInputFiles(files);
  await expect(page.getByRole("status").first()).toContainText(count + "点追加", { timeout: 60_000 });
}

test("既存シリーズとページ全体の比較が使える", async ({ page }) => {
  await page.goto("/ja/kanri-demo/bulk");
  await expect(page.getByRole("heading", { name: "作品の一括管理" })).toBeVisible();
  await expect(page.getByTestId("bulk-manager")).toContainText("178");
  await expect(page.getByTestId("full-page-preview")).toBeVisible();
  await expect(page.frameLocator('iframe[title="編集ページ全体"]').locator(".portfolioHero h1")).toContainText("Canvas Botanical Studies");
  await page.getByTestId("compare-button").click();
  await expect(page.locator('iframe[title="変更前（公開ページのデータ）"]')).toHaveCount(1);
  await expect(page.locator('iframe[title="変更後（下書き）"]')).toHaveCount(1);
  await page.screenshot({ path: "test-results/bulk-before-after-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "スマホ" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId("full-page-preview")).toBeVisible();
  await page.screenshot({ path: "test-results/bulk-before-after-phone.png", fullPage: true });
});

for (const count of [1, 10, 50, 100]) {
  test(count + "点を一括登録・一括保存できる", async ({ page }) => {
    await page.goto("/ja/kanri-demo/bulk");
    await upload(page, count);
    await page.getByTestId("save-draft").click();
    await expect(page.getByRole("status").first()).toContainText("すべての下書きを保存しました");
    await page.reload();
    await expect(page.getByTestId("bulk-manager")).toContainText(String(178 + count));
  });
}

test("キャプション編集、選択、非公開、プロジェクト追加、復元", async ({ page }) => {
  await page.goto("/ja/kanri-demo/bulk");
  const first = page.getByRole("textbox", { name: "MS-CS-001 captionJa" });
  await first.fill("果実の新しい日本語解説。");
  await expect(first).toHaveValue("果実の新しい日本語解説。");
  await page.getByRole("checkbox", { name: "MS-CS-001を選択" }).check();
  await expect(page.getByTestId("selected-count")).toHaveText("1");
  await page.getByRole("button", { name: "非公開", exact: true }).click();
  await expect(page.getByTestId("bulk-manager")).toContainText("非公開");
  await page.getByTestId("save-draft").click();
  await page.getByText("新しいプロジェクトを作成").click();
  await page.getByLabel("日本語名", { exact: true }).fill("新しい作品群");
  await page.getByLabel("英語名", { exact: true }).fill("New Project");
  await page.getByTestId("create-series").click();
  await expect(page.getByTestId("series-select")).toContainText("新しい作品群");
  await page.getByTestId("save-draft").click();
  await page.getByRole("button", { name: "以前の保存へ戻す" }).click();
  await expect(page.getByRole("status").first()).toContainText("前回保存時の状態に復元");
});

test("不正な拡張子・内容のファイルは拒否し、既存件数を保持", async ({ page }) => {
  await page.goto("/ja/kanri-demo/bulk");
  await page.locator("input[type=file]").setInputFiles({
    name: "wrong.png", mimeType: "image/png", buffer: Buffer.from("not-a-png"),
  });
  await expect(page.getByRole("status").first()).toContainText("画像形式とファイル内容が一致しません");
  await expect(page.getByTestId("bulk-manager")).toContainText("178");
});
