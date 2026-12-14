import { test, expect } from "@playwright/test";
import { promises as fs } from "node:fs";

const url = "http://127.0.0.1:3015";

test("既存作品管理室に無料プランの暗号化バックアップと公開前の差分確認を統合", async ({ page }) => {
  await page.goto("/ja/kanri-demo/visual/batch");
  await expect(page.getByRole("heading", { name: "作品の一括管理" })).toBeVisible();
  await expect(page.getByTestId("encrypted-backup-panel")).toBeVisible();
  await expect(page.getByTestId("free-release-panel")).toBeVisible();
  await expect(page.getByTestId("free-release-summary")).toContainText("178作品");
  await expect(page.getByTestId("free-release-panel")).toContainText("未発表作品");
  await page.screenshot({ path: "test-results/free-cms-pc.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId("encrypted-backup-panel")).toBeVisible();
  await page.screenshot({ path: "test-results/free-cms-mobile.png", fullPage: true });
});

test("無料プランでは、公開承認前のすべてのSanity POSTと画像アップロードを拒否", async ({ request }) => {
  const status = await request.get(url + "/api/owner/cms");
  expect(status.status()).toBe(200);
  const state = await status.json();
  expect(state.mode).toBe("free-local-only");
  expect(state.productionWritesEnabled).toBe(false);
  for (const action of ["dryRun","stage","publishTest","restore","importExistingAsset"]) {
    const response = await request.post(url + "/api/owner/cms", {
      headers: { "Origin": url, "x-cms-action": "1" },
      data: { action, catalog: { projects: [], text: {} } },
    });
    expect(response.status()).toBe(403);
  }
  const upload = await request.post(url + "/api/owner/cms/upload", {
    headers: { "Origin": url, "x-cms-action": "1" },
    multipart: { file: { name:"test.png", mimeType:"image/png", buffer:Buffer.from("TEST") } },
  });
  expect(upload.status()).toBe(403);
});

test("Sanity公開済み件数だけを読取可能で非公開カタログは送信しない", async ({ page }) => {
  const allRequests = [];
  page.on("request", (req) => {
    if (req.url().includes("/api/owner/cms")) allRequests.push(req);
  });
  await page.goto("/ja/kanri-demo/visual/batch");
  await page.getByTestId("read-public-sanity").click();
  await expect(page.getByTestId("free-sanity-audit")).toContainText("GitHub静的掲載 12系列・178点");
  expect(allRequests.length).toBeGreaterThan(0);
  for(const request of allRequests) {
    expect(request.method()).toBe("GET");
    expect(request.postData()).toBeNull();
  }
});

test("5列TSV一括編集と、非公開のページ全体の変更差分を確認", async ({ page }) => {
  await page.goto("/ja/kanri-demo/visual/batch");
  await page.getByText("表計算ソフトからまとめて貼り付け").click();
  const rows = [
    ["workId","titleJa","titleEn","captionJa","captionEn"],
    ["MS-CS-001","りんごの肖像","Apple Portrait","非公開の日本語キャプション","Private English Caption"],
    ["MS-CS-002","梨の肖像","Pear Portrait","2点目の非公開説明","Second private English caption"],
  ];
  const input = rows.map((columns) => columns.join("\t")).join("\n");
  const outbound = [];
  page.on("request", (req) => {
    if (req.method() !== "GET" && !req.url().startsWith(url + "/__next")) outbound.push(req.url());
  });
  await page.getByTestId("caption-batch-input").fill(input);
  await page.getByTestId("caption-batch-apply").click();
  await expect(page.getByRole("textbox", { name: "タイトル MS-CS-001" })).toHaveValue("Apple Portrait");
  await page.getByTestId("view-local-diff").click();
  await expect(page.getByTestId("free-release-diff")).toContainText("MS-CS-001");
  await expect(page.getByTestId("free-release-summary")).toContainText("変更 2件");
  expect(outbound).toEqual([]);
  await expect(page.getByTestId("export-local-release-review")).toBeDisabled();
  await page.getByRole("button", { name: "一括保存", exact: true }).click();
  await expect(page.getByTestId("export-local-release-review")).toBeDisabled();
  await page.getByTestId("review-confirmation").check();
  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("export-local-release-review").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^cms-local-review-[a-f0-9]{10}\.json$/);
  const body = JSON.parse(await fs.readFile(await download.path(), "utf8"));
  expect(body.productionWriteAuthorized).toBe(false);
  expect(body.changes).toHaveLength(2);
  await page.getByRole("button", { name: "日本語", exact:true }).click();
  await expect(page.getByRole("textbox", { name: "キャプション MS-CS-001" }))
    .toHaveValue("非公開の日本語キャプション");
});

test("パスフレーズが短い場合やバックアップ未作成の状態では復元不可", async ({ page }) => {
  await page.goto("/ja/kanri-demo/visual/batch");
  await expect(page.getByTestId("export-encrypted-backup")).toBeDisabled();
  await expect(page.getByTestId("restore-encrypted-backup")).toBeDisabled();
  await page.getByRole("textbox", { name: "キャプション MS-CS-001" }).fill("保存していない変更");
  await expect(page.getByTestId("export-encrypted-backup")).toBeDisabled();
});

test("暗号化した写真原本・履歴をバックアップ、誤った鍵と改ざんを拒否して復元", async ({ page }) => {
  test.setTimeout(240_000);
  const unapprovedPosts = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" && !request.url().startsWith("data:")) {
      unapprovedPosts.push(request.method() + " " + request.url());
    }
  });
  await page.goto("/ja/kanri-demo/visual/batch");
  const text = page.getByRole("textbox", { name: "キャプション MS-CS-001" });
  await text.fill("保存版Aのキャプション");
  await page.getByRole("button", { name: "一括保存", exact:true }).click();
  await expect(page.getByTestId("free-release-summary")).toContainText("178作品");
  const secret = "safe-backup-passphrase-for-browser-2026";
  await page.getByLabel("バックアップ用パスフレーズ").fill(secret);
  await page.getByLabel("確認用のパスフレーズ").fill(secret);
  const exportDownload = page.waitForEvent("download", { timeout: 480_000 });
  await page.getByTestId("export-encrypted-backup").click();
  const downloaded = await exportDownload;
  expect(downloaded.suggestedFilename().endsWith(".mscms")).toBe(true);
  const fullPath = await downloaded.path();
  const meta = await fs.stat(fullPath);
  // All 178 known original photographs are present in the encrypted archive.
  expect(meta.size).toBeGreaterThan(150 * 1024 * 1024);
  await expect(page.getByTestId("backup-result")).toContainText("暗号化バックアップ");
  await text.fill("保存版Bのキャプション");
  await page.getByRole("button", { name: "一括保存", exact:true }).click();

  await page.getByLabel("暗号化バックアップファイル").setInputFiles(fullPath);
  await page.getByRole("checkbox", { name: "現在の下書きを置き換えることを確認" }).check();
  await page.getByLabel("バックアップ用パスフレーズ").fill("this-is-the-wrong-passphrase");
  await expect(page.getByTestId("restore-encrypted-backup")).toBeEnabled();
  await page.getByTestId("restore-encrypted-backup").click();
  await expect(page.getByTestId("backup-result")).toContainText("復号");
  await expect(page.getByTestId("encrypted-backup-panel")).toHaveAttribute("aria-busy", "false");
  await expect(text).toHaveValue("保存版Bのキャプション");

  // Flip a byte in the first encrypted segment. The full archive stays on
  // disk and is never uploaded. Authentication must reject it before writes.
  const damaged = fullPath + ".tampered.mscms";
  await fs.copyFile(fullPath, damaged);
  const handle = await fs.open(damaged, "r+");
  try {
    const header = Buffer.alloc(4);
    await handle.read(header, 0, 4, 8);
    const encryptedStart = 12 + header.readUInt32BE(0);
    const byte = Buffer.alloc(1);
    await handle.read(byte, 0, 1, encryptedStart);
    byte[0] ^= 1;
    await handle.write(byte, 0, 1, encryptedStart);
  } finally { await handle.close(); }

  await page.getByLabel("暗号化バックアップファイル").setInputFiles(damaged);
  await page.getByRole("checkbox", { name: "現在の下書きを置き換えることを確認" }).check();
  await page.getByLabel("バックアップ用パスフレーズ").fill(secret);
  await expect(page.getByTestId("restore-encrypted-backup")).toBeEnabled();
  await page.getByTestId("restore-encrypted-backup").click();
  await expect(page.getByTestId("backup-result")).toContainText("復号");
  await expect(page.getByTestId("encrypted-backup-panel")).toHaveAttribute("aria-busy", "false");
  await expect(text).toHaveValue("保存版Bのキャプション");

  await page.getByLabel("暗号化バックアップファイル").setInputFiles(fullPath);
  await page.getByRole("checkbox", { name: "現在の下書きを置き換えることを確認" }).check();
  await page.getByLabel("バックアップ用パスフレーズ").fill(secret);
  await expect(page.getByTestId("restore-encrypted-backup")).toBeEnabled();
  await page.getByTestId("restore-encrypted-backup").click();
  await expect(page.getByTestId("backup-result")).toContainText("復元しました", { timeout:480_000 });
  await expect(text).toHaveValue("保存版Aのキャプション");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "キャプション MS-CS-001" }))
    .toHaveValue("保存版Aのキャプション");
  await expect(page.getByTestId("undo-imported-backup")).toBeEnabled();
  await page.getByTestId("undo-imported-backup").click();
  await expect(page.getByRole("textbox", { name: "キャプション MS-CS-001" }))
    .toHaveValue("保存版Bのキャプション");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "キャプション MS-CS-001" }))
    .toHaveValue("保存版Bのキャプション");
  expect(unapprovedPosts).toEqual([]);
});

test("手作業を減らすため変更を6.5秒後に自動保存して再起動後も残す", async ({ page }) => {
  test.setTimeout(45_000);
  await page.goto("/ja/kanri-demo/visual/batch");
  const value = "自動保存の検証済み日本語キャプション";
  await page.getByRole("button", { name: "日本語", exact:true }).click();
  await page.getByRole("textbox", { name: "キャプション MS-CS-001" }).fill(value);
  await expect(page.getByText("未保存", { exact:true })).toBeVisible();
  await expect(page.getByText("保存済み", { exact:true })).toBeVisible({ timeout: 20000 });
  await page.reload();
  await page.getByRole("button", { name: "日本語", exact:true }).click();
  await expect(page.getByRole("textbox", { name: "キャプション MS-CS-001" })).toHaveValue(value);
});


test("178原本を全点照合してローカルテスト公開、途中失敗後も元の状態を保持し復元",async({page})=>{
  test.setTimeout(240_000);
  const sends=[];
  page.on("request",(req)=>{
    if(req.method()!=="GET")sends.push(req.method()+" "+req.url());
  });
  await page.goto("/ja/kanri-demo/visual/batch");
  await page.getByRole("textbox",{name:"キャプション MS-CS-001"}).fill("isolated rehearsal 1");
  await page.getByRole("button",{name:"一括保存",exact:true}).click();
  await page.getByTestId("view-local-diff").click();
  await page.getByTestId("review-confirmation").check();
  const initial=await page.getByTestId("sim-publish-status").textContent();
  expect(initial).toContain("静的サイト");
  await page.getByTestId("sim-fail").click();
  await expect(page.getByRole("status").last()).toContainText("意図的に途中失敗",{timeout:90000});
  expect(await page.getByTestId("sim-publish-status").textContent()).toBe(initial);
  await page.getByTestId("sim-publish").click();
  await expect(page.getByRole("status").last()).toContainText("端末内のテスト公開に成功",{timeout:90000});
  const one=await page.getByTestId("sim-publish-status").textContent();
  expect(one).not.toEqual(initial);
  await page.getByRole("textbox",{name:"キャプション MS-CS-001"}).fill("isolated rehearsal 2");
  await page.getByRole("button",{name:"一括保存",exact:true}).click();
  await page.getByTestId("review-confirmation").check();
  await page.getByTestId("sim-publish").click();
  await expect(page.getByRole("status").last()).toContainText("端末内のテスト公開に成功",{timeout:90000});
  const two=await page.getByTestId("sim-publish-status").textContent();
  expect(two).not.toEqual(one);
  await page.getByTestId("sim-rollback").click();
  await expect(page.getByRole("status").last()).toContainText("直前の正常な状態",{timeout:20000});
  const back=await page.getByTestId("sim-publish-status").textContent();
  expect(back).toContain(one.match(/テスト公開版：([a-f0-9]+)/)[1]);
  await page.reload();
  await expect(page.getByTestId("sim-publish-status")).toContainText(one.match(/テスト公開版：([a-f0-9]+)/)[1]);
  expect(sends).toEqual([]);
});
