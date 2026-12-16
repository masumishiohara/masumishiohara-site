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

test("作品ID一致の安全な一括差し替えをページ全体で比較", async ({ page }) => {
  await page.goto("/ja/kanri-demo/bulk");
  await page.getByLabel("登録方法").selectOption("match");
  await page.locator("input[type=file]").setInputFiles({
    name: "MS-CS-001.png", mimeType: "image/png", buffer: PNG,
  });
  await expect(page.getByRole("status").first()).toContainText("1点差し替え");
  await page.getByTestId("compare-button").click();
  const before = await page.frameLocator('iframe[title="変更前（公開ページのデータ）"]')
    .locator(".featuredImage img").getAttribute("src");
  const after = await page.frameLocator('iframe[title="変更後（下書き）"]')
    .locator(".featuredImage img").getAttribute("src");
  expect(before).toContain("/gallery/canvas-botanical-studies/001.jpg");
  expect(after).toMatch(/^blob:/);
  await page.screenshot({ path: "test-results/bulk-replacement-before-after.png", fullPage: true });
});

test("TSV一括キャプション変更と選択作品の並び替え", async ({ page }) => {
  await page.goto("/ja/kanri-demo/bulk");
  await page.getByText("表計算ソフトから複数の作品情報を一括貼り付け（TSV）").click();
  const rows = [
    ["workId", "titleJa", "titleEn", "captionJa", "captionEn"],
    ["MS-CS-001", "赤い果実", "Red Fruit", "日本語の解説", "English caption"],
    ["MS-CS-002", "黄色い果実", "Yellow Fruit", "別の解説", "Another caption"],
  ];
  const data = rows.map((row) => row.join(String.fromCharCode(9))).join(String.fromCharCode(10));
  await page.getByTestId("caption-tsv").fill(data);
  await page.getByTestId("apply-tsv").click();
  await expect(page.getByRole("status").first()).toContainText("2件の作品情報");
  await expect(page.getByRole("textbox", { name: "MS-CS-001 captionJa" })).toHaveValue("日本語の解説");
  await page.getByRole("checkbox", { name: "MS-CS-002を選択" }).check();
  await page.getByRole("button", { name: "上へ", exact: true }).click();
  await expect(page.locator("tbody tr").first().locator("code")).toHaveText("MS-CS-002");
});

test("ページ全体の読み込み失敗後に自分で再試行できる", async ({ page }) => {
  await page.route("**/works/canvas-botanical-studies", (route) => route.abort());
  await page.goto("/ja/kanri-demo/bulk");
  await expect(page.getByTestId("retry-preview")).toBeVisible();
  await page.unroute("**/works/canvas-botanical-studies");
  await page.getByTestId("retry-preview").click();
  await expect(page.frameLocator('iframe[title="編集ページ全体"]')
    .locator(".portfolioHero h1")).toContainText("Canvas Botanical Studies");
});

test("未保存のキャプション変更を取り消せる", async ({ page }) => {
  await page.goto("/ja/kanri-demo/bulk");
  const caption = page.getByRole("textbox", { name: "MS-CS-001 captionJa" });
  await caption.fill("一度だけ入力して保存しない文章");
  await expect(caption).toHaveValue("一度だけ入力して保存しない文章");
  await page.getByTestId("discard-changes").click();
  await expect(caption).toHaveValue("");
  await expect(page.getByRole("status").first()).toContainText("未保存の変更を取り消し");
});

test("作品IDが一致しない差し替えは拒否し既存データを保持", async ({ page }) => {
  await page.goto("/ja/kanri-demo/bulk");
  await page.getByLabel("登録方法").selectOption("match");
  await page.locator("input[type=file]").setInputFiles({
    name: "NOT-A-WORK-ID.png", mimeType: "image/png", buffer: PNG,
  });
  await expect(page.getByRole("status").first()).toContainText("対応する作品IDがありません");
  await expect(page.getByTestId("bulk-manager")).toContainText("178 作品");
});

test("日本語の作品タイトル・ステートメントをページ全体の中で表示できる", async ({ page }) => {
  await page.goto("/ja/kanri-demo/bulk");
  await page.getByRole("textbox", { name: "MS-CS-001 titleJa" }).fill("果実のかたち");
  await page.getByLabel("ステートメント（日本語）").fill("日本語の新しいステートメント");
  await page.getByTestId("locale-japanese").click();
  const preview = page.frameLocator('iframe[title="編集ページ全体"]');
  await expect(preview.locator(".featuredText h2")).toHaveText("果実のかたち");
  await expect(preview.locator(".portfolioHero p:last-child")).toHaveText("日本語の新しいステートメント");
  await page.getByRole("button", { name: "English" }).click();
  await expect(preview.locator(".featuredText h2")).toContainText("Canvas Botanical Studies");
});

test("100点を複数シリーズ横断で安全に一括差し替える", async ({ page }) => {
  await page.goto("/ja/kanri-demo/bulk");
  await page.getByLabel("登録方法").selectOption("match");
  await page.getByTestId("all-series-match").check();
  // The 100 distinct IDs span six series, rather than just one (max 47).
  const groups = [
    ["MS-CS", 47], ["MS-AT", 7], ["MS-VL", 17],
    ["MS-BG", 22], ["MS-GP", 4], ["MS-SS", 3],
  ];
  const files = groups.flatMap(([code, count]) =>
    Array.from({ length: count }, (_, i) => ({
      name: code + "-" + String(i + 1).padStart(3, "0") + ".png",
      mimeType: "image/png",
      buffer: PNG,
    })),
  );
  expect(files).toHaveLength(100);
  await page.locator("input[type=file]").setInputFiles(files);
  await expect(page.getByRole("status").first()).toContainText("100点差し替え", { timeout: 60_000 });
  await page.getByTestId("save-draft").click();
  await expect(page.getByRole("status").first()).toContainText("すべての下書きを保存しました");
  await page.reload();
  await expect(page.getByTestId("bulk-manager")).toContainText("178 作品");
  await page.getByTestId("series-select").selectOption("antique-botanical-studies");
  const row = page.locator("tbody tr").first();
  await expect(row.locator("code")).toHaveText("MS-AT-001");
  await expect(row.locator("img")).toHaveAttribute("src", /^blob:/);
});

test("変更前後のページ全体のスクロール位置が連動する", async ({ page }) => {
  await page.goto("/ja/kanri-demo/bulk");
  await page.getByTestId("compare-button").click();
  const scrollers = page.getByTestId("preview-scroll");
  await expect(scrollers).toHaveCount(2);
  await expect.poll(() => scrollers.nth(0).evaluate((node) => node.scrollHeight - node.clientHeight)).toBeGreaterThan(100);
  await scrollers.nth(0).evaluate((node) => {
    node.scrollTop = (node.scrollHeight - node.clientHeight) * 0.55;
  });
  await expect.poll(async () => scrollers.nth(1).evaluate((node) =>
    node.scrollTop / Math.max(1, node.scrollHeight - node.clientHeight),
  )).toBeGreaterThan(0.45);
});
