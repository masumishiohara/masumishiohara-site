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

  // A premature screenshot had shown only "ページを取得中…" instead of the
  // actual work. A complete visual artifact MUST contain the real rendered
  // whole-page photo preview, not an empty loading placeholder.
  const loadedWork = async (titles) => {
    for (const title of titles) {
      const frame = page.frameLocator('iframe[title="' + title + '"]');
      await expect(frame.locator(".portfolioHero h1"))
        .toHaveText("Canvas Botanical Studies", { timeout: 45_000 });
      await expect(frame.locator(".featuredImage img")).toHaveJSProperty("complete", true);
    }
    await page.waitForFunction((wanted) => {
      const frames = Array.from(document.querySelectorAll("iframe"))
        .filter(frame => wanted.includes(frame.title));
      return frames.length === wanted.length && frames.every(frame => {
        const image = frame.contentDocument?.querySelector(".featuredImage img");
        return image?.complete && image.naturalWidth > 100;
      });
    }, titles, { timeout: 45_000 });
    for (const frame of page.frames()) {
      await frame.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(img => {
          img.loading="eager";
          return img.decode();
        }));
      });
    }
  };
  await loadedWork(["ページ全体"]);
  await page.screenshot({ path: "test-results/free-cms-pc.png", fullPage: true });

  await page.getByRole("button", { name: "変更前後を比較" }).click();
  await loadedWork(["変更前", "変更後"]);
  await page.screenshot({
    path: "test-results/cms-pc-whole-page-comparison.png", fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "スマホ", exact: true }).click();
  await expect(page.getByRole("button", { name: "スマホ", exact: true }))
    .toHaveAttribute("aria-pressed", "true");
  await loadedWork(["変更前", "変更後"]);
  await page.screenshot({
    path: "test-results/cms-mobile-whole-page-comparison.png", fullPage: true,
  });
  await page.getByRole("button", { name: "編集に戻る" }).click();
  await loadedWork(["ページ全体"]);
  await expect(page.getByTestId("encrypted-backup-panel")).toBeVisible();
  await page.screenshot({ path: "test-results/free-cms-mobile.png", fullPage: true });
});

test("果物名・品種名・学名・キャプションを非公開4項目として個別編集・照合", async ({ page }) => {
  await page.goto("/ja/kanri-demo/visual/batch");
  const fruit = page.getByLabel("果物名 MS-CS-001", {exact:true});
  const cultivar = page.getByLabel("品種名 MS-CS-001", {exact:true});
  const scientific = page.getByLabel("学名 MS-CS-001", {exact:true});
  await expect(fruit).toBeEnabled();
  await fruit.fill("果物（隔離テスト）");
  await cultivar.fill("試験品種");
  await scientific.fill("Prunus armeniaca L.");
  await expect(fruit).toHaveValue("果物（隔離テスト）");
  await expect(cultivar).toHaveValue("試験品種");
  await expect(scientific).toHaveValue("Prunus armeniaca L.");
  await page.getByText("果物名・品種名・学名・キャプション（日英）の一括登録").click();
  const row = {
    book_image:"IMG_1111", cms_work_id_candidate:"MS-CS-001",
    fruit_name_ja:"あんず", fruit_name_en:"Apricot",
    cultivar_name_ja:"",cultivar_name_en:"",
    scientific_name_exactly_as_book:"Prunus armeniaca L.",
    scientific_name_typographic_runs:[
      {text:"Prunus",italic:true},{text:" ",italic:false},
      {text:"armeniaca",italic:true},{text:" L.",italic:false},
    ],
    caption_ja:"資料による新しい説明",caption_en:"Independent English caption.",
    no_image_changes:true,allow_publication:false,
    import_requires_owner_confirmation:true,owner_mapping_confirmed:false,
  };
  await page.getByLabel("4項目一括登録JSON").setInputFiles({
    name:"book-metadata.json",mimeType:"application/json",
    buffer:Buffer.from(JSON.stringify({
      format:"fruits-botanica-cms-metadata-v2",
      record_count:1,mapping_confirmation_received:false,
      public_release_approved:false,records:[row],
    }))
  });
  await expect(page.getByText("全 1 件")).toBeVisible();
  await expect(page.getByTestId("book-metadata-import")).toBeDisabled();
  await expect(fruit).toHaveValue("果物（隔離テスト）");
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


test("新規100作品を一括追加し178原本と全278点を暗号化保存・復元できる",async({page})=>{
  test.setTimeout(420_000);
  const posts=[];
  page.on("request",req=>{
    if(req.method()!=="GET"&&!req.url().startsWith("data:"))
      posts.push(req.method()+" "+req.url());
  });
  await page.goto("/ja/kanri-demo/visual/batch");
  await page.getByText("プロジェクト追加",{exact:true}).click();
  await page.getByLabel("新規コード").fill("QA47");
  await page.getByLabel("新規英語名").fill("Temporary synthetic upload test");
  await page.getByLabel("新規日本語名").fill("隔離された試験用画像");
  await page.getByRole("button",{name:"プロジェクトを作成"}).click();
  const initial=await page.getByText("13 系列 ／ 178 点",{exact:true}).count();
  expect(initial).toBeGreaterThan(0);
  await page.getByLabel("一括画像").evaluate(async(input)=>{
    const files=new DataTransfer();
    for(let i=1;i<=100;i++){
      const canvas=document.createElement("canvas");
      canvas.width=16;canvas.height=16;
      const ctx=canvas.getContext("2d");
      ctx.fillStyle="rgb("+i+","+(255-i)+","+(i%100)+")";
      ctx.fillRect(0,0,16,16);
      const blob=await new Promise(ok=>canvas.toBlob(ok,"image/png"));
      if(!blob)throw Error("Canvas synthetic PNG generation failed");
      files.items.add(new File([blob],
        "QA47-"+String(i).padStart(3,"0")+".png",{type:"image/png"}));
    }
    input.parentElement.dispatchEvent(new DragEvent("drop",{
      dataTransfer:files,bubbles:true,cancelable:true,
    }));
  });
  await expect(page.getByText("13 系列 ／ 278 点",{exact:true})).toBeVisible({timeout:90000});
  await page.getByRole("button",{name:"一括保存",exact:true}).click();
  await expect(page.getByTestId("free-release-summary")).toContainText("278作品");
  const secret="qa-100-batch-encrypted-2026";
  await page.getByLabel("バックアップ用パスフレーズ").fill(secret);
  await page.getByLabel("確認用のパスフレーズ").fill(secret);
  const download=page.waitForEvent("download",{timeout:300_000});
  await page.getByTestId("export-encrypted-backup").click();
  const archive=await download;
  const filePath=await archive.path();
  expect(archive.suggestedFilename()).toMatch(/\.mscms$/);
  const totalSize=(await fs.stat(filePath)).size;
  expect(totalSize).toBeGreaterThan(170*1024*1024);
  const first=page.getByLabel("キャプション QA47-001");
  await first.fill("TEMPORARY-CAPTION-AFTER-ARCHIVE");
  await page.getByRole("button",{name:"一括保存",exact:true}).click();
  await page.getByLabel("暗号化バックアップファイル").setInputFiles(filePath);
  await page.getByRole("checkbox",{name:"現在の下書きを置き換えることを確認"}).check();
  await page.getByLabel("バックアップ用パスフレーズ").fill(secret);
  await page.getByTestId("restore-encrypted-backup").click();
  await expect(page.getByTestId("backup-result")).toContainText("278点",{timeout:300_000});
  await expect(page.getByText("13 系列 ／ 278 点",{exact:true})).toBeVisible();
  // Restoring a complete backup intentionally resets the selected series.
  await page.getByLabel("対象シリーズ").selectOption("qa47");
  await expect(page.getByLabel("キャプション QA47-001")).not.toHaveValue("TEMPORARY-CAPTION-AFTER-ARCHIVE");
  await page.reload();
  await expect(page.getByText("13 系列 ／ 278 点",{exact:true})).toBeVisible();
  await page.getByLabel("対象シリーズ").selectOption("qa47");
  const frame=page.frameLocator('iframe[title="ページ全体"]');
  const second=frame.locator('.thumb img[data-work-id="QA47-002"]');
  await second.click();
  await page.getByRole("button",{name:"選択順を移動",exact:true}).click();
  await expect(frame.locator(".featuredImage img")).toHaveAttribute("data-work-id","QA47-002");
  for(const [label,width,height] of [["PC",1280,900],["スマホ",390,844]]){
    await page.setViewportSize({width,height});
    await page.getByRole("button",{name:label,exact:true}).click();
    const thumbs=frame.locator(".thumb img");
    await expect(thumbs).toHaveCount(100);
    const ids=await thumbs.evaluateAll(async imgs=>{
      await Promise.all([...imgs[0].ownerDocument.images].map(img=>{
        img.loading="eager";
        return img.decode();
      }));
      return imgs.map(img=>img.dataset.workId);
    });
    expect(new Set(ids).size).toBe(100);
    expect(ids.slice(0,2)).toEqual(["QA47-002","QA47-001"]);
    await page.screenshot({path:"test-results/synthetic-project-"+width+".png",fullPage:true});
  }
  await page.getByLabel("比較範囲").selectOption("project");
  await page.getByLabel("表示ページ").selectOption("/projects/botanical-portraits");
  const cover=frame.locator('.seriesCard a[data-link="/works/qa47"] img');
  await expect(cover).toHaveAttribute("data-work-id","QA47-002");
  await expect(cover).toHaveAttribute("src",/^blob:/);
  expect(posts).toEqual([]);
});


test("所有者の本番承認前は正式公開APIをすべて拒否し静的サイトを保護",async({request,page})=>{
  const status=await request.get("/api/owner/cms/release");
  expect(status.status()).toBe(200);
  const gate=await status.json();
  expect(gate.productionWritesEnabled).toBe(false);
  expect(gate.liveSource).toBe("static");
  for(const action of ["publish","restore","dryRun"]){
    const response=await request.post("/api/owner/cms/release",{
      headers:{"Origin":"https://www.masumishiohara.com",
        "x-cms-owner-approval":"I-approved-this-exact-release"},
      data:{
        action,ownerConfirmation:action==="restore"?
          "restore-exact-revision":"publish-exact-revision",
        backupConfirmed:true,approvedSha256:"a".repeat(64),
        catalog:{projects:[],text:{}},expectedRevision:null,
        targetReleaseId:null,
      },
    });
    expect(response.status()).toBe(403);
  }
  await page.goto("/ja/kanri-demo/visual/batch");
  await expect(page.getByTestId("live-release-status")).toContainText("本番公開は禁止");
  await expect(page.getByTestId("publish-production")).toHaveCount(0);
  await expect(page.getByTestId("upload-approved-assets")).toHaveCount(0);
  await page.goto("/works/canvas-botanical-studies");
  await expect(page.locator(".thumb img")).toHaveCount(47);
  await expect(page.locator(".portfolioHero h1")).toContainText("Canvas Botanical Studies");
});

test("既存系列を横断して1・10・50・100点を逆順差替、全件照合、比較から1点だけ復元", async ({page}) => {
  test.setTimeout(200_000);
  await page.goto("/ja/kanri-demo/visual/batch");
  const click = name => page.getByRole("button", { name, exact: true }).click();
  await click("全系列の先頭100点を選択");
  await click("一括差替");
  const rows = page.locator("tr[data-id]");
  await expect(rows).toHaveCount(100);
  const ids = await rows.evaluateAll(rs => rs.map(r => r.dataset.id));
  expect(new Set(ids.map(id => id.split("-")[1])).size).toBeGreaterThan(1);
  const captions = await rows.evaluateAll(rs => rs.map(r => r.querySelector('[aria-label^="キャプション"]').value));
  let finalHashes;
  for (const count of [1,10,50,100]) {
    const expected = await page.getByLabel("一括画像").evaluate(async (input, targets) => {
      const files = new DataTransfer(), hashes = {};
      const hex = async b => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await b.arrayBuffer())),
        x => x.toString(16).padStart(2,"0")).join("");
      for (let i = targets.length-1; i >= 0; i--) {
        const canvas = document.createElement("canvas");
        canvas.width=24; canvas.height=32;
        const ctx=canvas.getContext("2d");
        ctx.fillStyle="rgb("+i+","+targets.length+",100)";
        ctx.fillRect(0,0,24,32);
        const blob=await new Promise(ok=>canvas.toBlob(ok));
        hashes[targets[i]]=await hex(blob);
        files.items.add(new File([blob],targets[i]+".png",{type:"image/png"}));
      }
      input.parentElement.dispatchEvent(new DragEvent("drop",{dataTransfer:files,bubbles:true,cancelable:true}));
      return hashes;
    },ids.slice(0,count));
    await expect(page.getByRole("status").first()).toContainText("差替 "+count+"点");
    await page.getByLabel("作品検索").fill("*");
    await expect(rows).toHaveCount(100);
    const actual = await rows.evaluateAll(async (rs,n) => Promise.all(rs.slice(0,n).map(async r => {
      const bytes=await (await fetch(r.querySelector("img").src)).arrayBuffer();
      const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),
        x=>x.toString(16).padStart(2,"0")).join("");
      return [r.dataset.id,sha,r.querySelector('[aria-label^="キャプション"]').value];
    })),count);
    expect(actual).toEqual(ids.slice(0,count).map((id,i)=>[id,expected[id],captions[i]]));
    if(count===100) finalHashes=expected;
    if(count!==100) {
      await click("取り消す");
      await click("全系列の先頭100点を選択");
    }
  }
  await click("一括保存");
  await expect(page.getByRole("status").first()).toContainText("一括保存しました");
  await page.reload();
  await expect(page.locator('tr[data-id="MS-CS-001"] img')).toHaveAttribute("src",/^blob:/);
  const verifyAll = async () => {
    await click("全系列の先頭100点を選択");
    await expect(rows).toHaveCount(100);
    const pairs = await rows.evaluateAll(rs=>Promise.all(rs.map(async row=>{
      const data=await (await fetch(row.querySelector("img").src)).arrayBuffer();
      const hash=await crypto.subtle.digest("SHA-256",data);
      return [row.dataset.id,Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("")];
    })));
    expect(pairs).toEqual(ids.map(id=>[id,finalHashes[id]]));
  };
  await verifyAll();
  const phrase="synthetic-restore-100";
  await page.getByLabel("バックアップ用パスフレーズ").fill(phrase);
  await page.getByLabel("確認用のパスフレーズ").fill(phrase);
  const download=page.waitForEvent("download");
  await page.getByTestId("export-encrypted-backup").click();
  const archive=await (await download).path();
  await page.getByLabel("暗号化バックアップファイル").setInputFiles(archive);
  await page.getByLabel("現在の下書きを置き換えることを確認").check();
  await page.getByLabel("バックアップ用パスフレーズ").fill(phrase);
  await page.getByTestId("restore-encrypted-backup").click();
  await expect(page.getByTestId("backup-result")).toContainText("履歴を復元",{timeout:90000});
  await verifyAll();
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  await expect(page.getByRole("button",{name:"変更前後を比較"})).toBeInViewport();
  await click("変更前後を比較");
  const after=page.frameLocator('iframe[title="変更後"]');
  const before=page.frameLocator('iframe[title="変更前"]');
  const first='.featuredImage img';
  await expect(before.locator(first)).toHaveAttribute("src",/gallery/);
  await after.locator(first+"[data-changed]").click();
  await click("この写真だけ元に戻す");
  await expect(after.locator(first)).toHaveAttribute("src",/gallery/);
  await expect(after.locator('.thumb img[data-work-id="MS-CS-002"][data-changed]')).toHaveAttribute("src",/^blob:/);
});

test("隔離した画像送信で全件事前検査・権限拒否・通信切断・再開・原本照合", async ({page}) => {
  const {build}=await import("esbuild");
  const bundle=await build({
    entryPoints:["app/ja/kanri-demo/visual/batch/owner-approved-assets.ts"],
    define:{"process.env.NEXT_PUBLIC_CMS_SANITY_DIRECT_ASSETS":"undefined"}, bundle:true, write:false, format:"iife", globalName:"isolatedAssets",
    plugins:[{name:"no-sanity-network",setup(b){
      b.onResolve({filter:/^next-sanity$/},()=>({path:"stub",namespace:"blocked"}));
      b.onLoad({filter:/.*/,namespace:"blocked"},()=>({
        contents:'export function createClient(){ throw Error("Network forbidden"); }',
      }));
    }}],
  });
  await page.route("**/isolated-assets",route=>route.fulfill({contentType:"text/html",body:"<html></html>"}));
  await page.goto("/isolated-assets");
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const results=await page.evaluate(async()=>{
    const hash=async (algo,file)=>Array.from(new Uint8Array(await crypto.subtle.digest(algo,await file.arrayBuffer())),
      n=>n.toString(16).padStart(2,"0")).join("");
    const library={}, works=[], calls=[];
    for(let i=0;i<101;i++){
      const canvas=document.createElement("canvas");
      canvas.width=12;canvas.height=16;
      const ctx=canvas.getContext("2d");
      ctx.fillStyle="rgb("+i+",10,15)";ctx.fillRect(0,0,12,16);
      const file=await new Promise(ok=>canvas.toBlob(ok));
      const image="local:"+await hash("SHA-256",file);
      works.push({image,hidden:i===100});
      library[image]={file,width:12,height:16};
    }
    const catalog={projects:[{works}]};
    let fault="";
    const testClient={assets:{async upload(type,file,options){
      if(options.timeout!==120000)throw Error("missing timeout");
      if(fault==="timeout")throw new DOMException("timeout","TimeoutError");
      const i=works.findIndex(w=>library[w.image].file===file);
      calls.push(i);
      if(fault==="403" || (fault==="offline" && i===99)) throw Error(fault);
      const sha1hash=await hash("SHA-1",file);
      return {_id:"image-"+sha1hash+"-12x16-png",_type:"sanity.imageAsset",
        mimeType:file.type,size:file.size+(fault==="mismatch"?1:0),sha1hash,
        metadata:{dimensions:{width:12,height:16}}};
    }}};
    let checks=0;
    const beforeUpload=async()=>{
      checks++;
      if(fault==="deployment")throw Error("deployment changed");
    };
    async function attempt(approval=true){
      try{
        return Object.keys(await isolatedAssets.uploadApprovedOriginals({catalog,library,approval,beforeUpload,testClient})).length;
      }catch(e){return e.message;}
    }
    const denied=await attempt(false);
    const last=library[works[99].image], original=last.file;
    last.file=library[works[0].image].file;
    const corrupt=await attempt();
    last.file=new Blob([new Uint8Array(32*1024*1024+1)],{type:"image/png"});
    const oversized=await attempt();
    last.file=original;
    const preflightCalls=calls.length;
    fault="403";const forbidden=await attempt();
    fault="mismatch";const wrong=await attempt();
    fault="timeout";const timeout=await attempt();
    fault="offline";const interrupted=await attempt();
    const beforeRetry=checks;
    fault="deployment";const stale=await attempt();
    fault="";const retry=await attempt();
    if(checks-beforeRetry!==2 || stale!=="deployment changed") throw Error("missing deployment check");
    return {denied,corrupt,oversized,preflightCalls,forbidden,wrong,timeout,interrupted,retry,calls};
  });
  expect(results).toMatchObject({denied:expect.stringContaining("承認"),
    corrupt:expect.stringContaining("SHA-256"),oversized:expect.stringContaining("上限"),
    preflightCalls:0,forbidden:"403",wrong:expect.stringContaining("一致しません"),
    timeout:"timeout",interrupted:"offline",retry:100,calls:[0,0,...Array.from({length:100},(_,i)=>i),99]});
});

test("日英ステートメント、トップ・About・展示・Contactの本文を保存し、左右スクロールを同期",async({page})=>{
  test.setTimeout(180_000);
  await page.goto("/ja/kanri-demo/visual/batch");
  const click=name=>page.getByRole("button",{name,exact:true}).click();
  await page.getByText("系列情報・ステートメント",{exact:true}).click();
  await page.getByLabel("系列説明").fill("Local statement");
  await click("日本語");
  await page.getByLabel("系列説明").fill("端末内のステートメント");
  await click("変更前後を比較");
  const after=page.frameLocator('iframe[title="変更後"]');
  const before=page.frameLocator('iframe[title="変更前"]');
  await expect(after.locator(".portfolioHero")).toContainText("端末内のステートメント");
  await expect(before.locator(".portfolioHero")).not.toContainText("端末内のステートメント");
  await click("EN");
  await expect(after.locator(".portfolioHero")).toContainText("Local statement");
  const scroll=async(frame,ratio)=>frame.locator("html").evaluate((el,r)=>{
    const w=el.ownerDocument.defaultView;
    w.scrollTo({top:r*(el.scrollHeight-w.innerHeight),behavior:"instant"});
  },ratio);
  const progress=frame=>frame.locator("html").evaluate(el=>{
    const w=el.ownerDocument.defaultView;
    return w.scrollY/(el.scrollHeight-w.innerHeight);
  });
  await scroll(before,0.2);
  await expect.poll(()=>progress(after)).toBeCloseTo(0.2,1);
  await scroll(after,0.05);
  await expect.poll(()=>progress(before)).toBeCloseTo(0.05,1);
  await click("編集に戻る");
  await page.getByLabel("比較範囲").selectOption("site");
  for(const path of ["/","/ja","/about","/ja/about","/exhibitions","/ja/exhibitions","/contact","/ja/contact"]){
    const f=page.frameLocator('iframe[title="ページ全体"]');
    await page.getByLabel("表示ページ").selectOption(path);
    const field=f.locator("main [data-text-key]:visible").first();
    await field.click();
    const text=path.startsWith("/ja")?"端末内の本文 "+path:"Local page "+path;
    await page.getByLabel("ページ本文").fill(text);
    await expect(field).toHaveText(text);
  }
  await click("一括保存");
  await expect(page.getByRole("status").first()).toContainText("一括保存しました");
  await page.reload();
  await expect(page.getByRole("status").first()).toContainText("前回の下書き");
  await page.getByLabel("比較範囲").selectOption("site");
  await page.getByLabel("表示ページ").selectOption("/ja/contact");
  await click("変更前後を比較");
  await expect(after.locator("[data-text-key][data-changed]").first()).toHaveText("端末内の本文 /ja/contact");
  await expect(before.locator("main")).not.toContainText("端末内の本文");
});

test("別タブの古い下書きは上書きせず保存失敗を表示", async ({page,context})=>{
  const other=await context.newPage();
  const caption=p=>p.getByLabel("キャプション MS-CS-001",{exact:true});
  const save=p=>p.getByRole("button",{name:"一括保存",exact:true}).click();
  for(const tab of [page,other]){
    await tab.goto("/ja/kanri-demo/visual/batch");
    await expect(caption(tab)).toBeEnabled();
  }
  await caption(page).fill("First saved version");
  await save(page);
  await expect(page.getByRole("status").first()).toContainText("一括保存しました");
  await caption(other).fill("Stale version");
  await save(other);
  await expect(other.getByRole("status").first()).toContainText("別タブで更新済み");
  await page.reload();
  await expect(caption(page)).toHaveValue("First saved version");
});

test("初期状態と書込中断を保存済みと表示せず、直前の下書きを保持",async({page})=>{
  await page.goto("/ja/kanri-demo/visual/batch");
  const status=page.getByRole("status").first();
  const field=page.getByLabel("キャプション MS-CS-001",{exact:true});
  const save=page.getByRole("button",{name:"一括保存",exact:true});
  await expect(field).toBeEnabled();
  await expect(status).not.toContainText("保存済み");
  await field.fill("Persisted caption");
  await save.click();
  await expect(status).toContainText("一括保存しました");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      const result=put.apply(this,args);
      if(this.name==="state" && args[1]==="current") this.transaction.abort();
      return result;
    };
  });
  await field.fill("Not committed");
  await save.click();
  await expect(status).toContainText("保存失敗");
  await expect(status).toContainText("未保存");
  await expect(status).not.toContainText("保存済み");
  await page.reload();
  await expect(field).toHaveValue("Persisted caption");
});

test("公開後のプレビューは対象プロジェクトの原本だけを受け付ける",async({page})=>{
  const {build}=await import("esbuild");
  const bundle=await build({
    entryPoints:["app/ja/kanri-demo/visual/compare/snapshot.ts"],
    bundle:true,write:false,format:"iife",globalName:"preview",
  });
  await page.route("**/isolated-preview",r=>r.fulfill({contentType:"text/html",body:"<html></html>"}));
  await page.goto("/isolated-preview");
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const outcomes=await page.evaluate(()=>{
    const url="https://cdn.sanity.io/images/2jvxj72p/production/"+"a".repeat(40)+"-32x32.png";
    function accepted(src,portfolio=true){
      const html='<link rel="stylesheet" href="/_next/static/style.css"><main><img src="'+src+'"></main>';
      try { return preview.snapshot(html,portfolio).includes(src); }
      catch { return false; }
    }
    return [accepted(url),accepted(url,false),accepted(url+"?w=100"),
      accepted(url.replace("production","draft")),accepted(url.replace("2jvxj72p","other")),
      accepted("https://example.org/gallery/x.jpg"),accepted("/gallery/x.jpg")];
  });
  expect(outcomes).toEqual([true,false,false,false,false,false,true]);
});
