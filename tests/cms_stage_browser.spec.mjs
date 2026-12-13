import { test, expect } from "@playwright/test";
import { workSeries } from "../app/work-series-data.ts";

const url = "http://127.0.0.1:3015";
const catalog = {
  projects: workSeries.map((series) => ({
    ...series,
    works: series.works.map((work) => ({ ...work, captionFor: work.id })),
  })),
  text: {},
};
const post = (request, body, header = true) =>
  request.post(url + "/api/owner/cms", {
    headers: header
      ? { "Origin": url, "x-cms-action": "1", "Content-Type": "application/json" }
      : { "Content-Type": "application/json" },
    data: body,
  });

test("所有者の隔離CMSパネルが既存の管理画面に統合されている", async ({ page }) => {
  await page.goto("/ja/kanri-demo/visual/batch");
  await expect(page.getByRole("heading", { name: "作品の一括管理" })).toBeVisible();
  await expect(page.getByTestId("sanity-stage-panel")).toBeVisible();
  await expect(page.getByTestId("sanity-stage-panel")).toContainText("実サイトへの公開機能ではありません");
  await expect(page.getByTestId("stage-to-sanity")).toBeDisabled();
  await page.getByTestId("cms-dry-run").click();
  await expect(page.getByTestId("cms-plan")).toContainText("178点");
  await expect(page.getByTestId("cms-plan")).toContainText("エラー 0");
  await page.screenshot({ path: "test-results/cms-staging-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId("sanity-stage-panel")).toBeVisible();
  await page.screenshot({ path: "test-results/cms-staging-phone.png", fullPage: true });
});

test("既存178点を隔離下書きの候補として検証し本番へ書き込まない", async ({ request }) => {
  const response = await post(request, { action: "dryRun", catalog });
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body).toMatchObject({
    ready: false, projectCount: 12, workCount: 178, documentCount: 190,
    issues: [],
  });
  expect(body.missingAssets).toHaveLength(178);
  expect(body.capability.configured).toBe(false);
  // A complete image mapping validates as a rehearsal plan without writing.
  const images = workSeries.flatMap((series) => series.works.map((work) => work.image));
  const imageMap = Object.fromEntries(images.map((path, i) =>
    [path, { assetId: "image-x" + (i + 1) + "-3x4-jpg" }]));
  const mappedResponse = await post(request, { action: "dryRun", catalog, imageMap });
  const mapped = await mappedResponse.json();
  expect(mapped.ready).toBe(true);
  expect(mapped.missingAssets).toEqual([]);
});

test("隔離Sanityが未設定の場合、保存と公開が拒否される", async ({ request }) => {
  const status = await request.get(url + "/api/owner/cms?view=status");
  expect(status.status()).toBe(200);
  const summary = await status.json();
  expect(summary.configured).toBe(false);
  const images = workSeries.flatMap((series) => series.works.map((work) => work.image));
  const imageMap = Object.fromEntries(images.map((path, i) =>
    [path, { assetId: "image-x" + (i + 1) + "-3x4-jpg" }]));
  const denied = await post(request, {
    action: "stage", catalog, imageMap, expectedRev: null,
  });
  expect(denied.status()).toBe(503);
  expect((await denied.json()).error).toContain("トークン");
  const publish = await post(request, {
    action: "publishTest", batchId: "never-staged",
    confirmation: "PUBLISH_TO_ISOLATED_SANITY_DATASET",
  });
  expect(publish.status()).toBe(503);
});

test("Origin / 管理操作ヘッダーが欠けた書き込みを遮断", async ({ request }) => {
  const denied = await post(request, { action: "dryRun", catalog }, false);
  expect(denied.status()).toBe(403);
});

test("不正な作品IDの重複や参照切れを下書き保存前に拒否", async ({ request }) => {
  const broken = structuredClone(catalog);
  broken.projects[0].works[1].id = broken.projects[0].works[0].id;
  const validation = await post(request, { action: "dryRun", catalog: broken });
  const result = await validation.json();
  expect(result.ready).toBe(false);
  expect(result.issues.some((v) => v.includes("作品ID"))).toBe(true);
  const stage = await post(request, { action: "stage", catalog: broken });
  expect(stage.status()).toBe(422);
});

test("本番Sanityの公開データを読み取り専用で照合", async ({ page }) => {
  await page.goto("/ja/kanri-demo/visual/batch");
  await page.getByTestId("audit-sanity").click();
  await expect(page.getByTestId("sanity-audit")).toBeVisible();
  await expect(page.getByTestId("sanity-audit")).toContainText("静的作品 12系列・178点");
});

test("既存管理画面で5列TSVの日本語・英語を一括更新できる", async ({ page }) => {
  await page.goto("/ja/kanri-demo/visual/batch");
  await page.getByText("表計算ソフトからまとめて貼り付け").click();
  const rows = [
    ["workId","titleJa","titleEn","captionJa","captionEn"],
    ["MS-CS-001","リンゴの肖像","Apple portrait","日本語キャプション","English caption"],
    ["MS-CS-002","梨の肖像","Pear portrait","2点目の日本語","English for second work"],
  ];
  const tsv = rows.map((cols) => cols.join(String.fromCharCode(9)))
    .join(String.fromCharCode(10));
  await page.getByTestId("caption-batch-input").fill(tsv);
  await page.getByTestId("caption-batch-apply").click();
  await expect(page.getByText("表から一括編集 2点", { exact: false })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "タイトル MS-CS-001" })).toHaveValue("Apple portrait");
  await expect(page.getByRole("textbox", { name: "キャプション MS-CS-001" })).toHaveValue("English caption");
  await page.getByRole("button", { name: "日本語", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "タイトル MS-CS-001" })).toHaveValue("リンゴの肖像");
  await expect(page.getByRole("textbox", { name: "キャプション MS-CS-001" })).toHaveValue("日本語キャプション");
});

test("既存画像のURL取り込みはGitHubに登録された原画像パスだけを許可", async ({ request }) => {
  const evil = await post(request, {
    action: "importExistingAsset", sourcePath: "https://untrusted.example/secret.jpg",
  });
  expect(evil.status()).toBe(403);
  const existing = await post(request, {
    action: "importExistingAsset", sourcePath: "/gallery/canvas-botanical-studies/001.jpg",
  });
  // Valid path but deliberately missing test-dataset credentials: no upload.
  expect(existing.status()).toBe(503);
});
