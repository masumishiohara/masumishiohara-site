import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
test.beforeEach(() => {
  const dir = process.env.CMS_TEST_DIR;
  rmSync(join(dir, "active"), { force: true });
  writeFileSync(join(dir, "pending"), "");
});
const secret = "8".repeat(64); // Synthetic CI-only key.
const bootstrapOrigin = "http://127.0.0.1:39999";
const editorOrigin = "http://127.0.0.1:3025";

test("unauthorized browser cannot view CMS or use owner APIs", async ({ request }) => {
  for (const path of [
    "/ja/kanri-demo/visual",
    "/ja/kanri-demo/visual/batch",
    "/ja/kanri-demo/visual/compare",
    "/api/owner/cms",
    "/api/owner/cms/release",
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
  }
  expect((await request.get("/")).status()).toBe(200);
  expect((await request.get("/api/owner/local-login")).status()).toBe(404);
});

test("local bootstrap rejects forged origins and incorrect secrets", async ({ request }) => {
  for (const attempt of [
    { origin: "https://www.masumishiohara.com", grant: secret, status: 404 },
    { origin: bootstrapOrigin, grant: "a".repeat(64), status: 403 },
    { origin: bootstrapOrigin, grant: "9".repeat(64), status: 403 },
    { origin: bootstrapOrigin, grant: "invalid", status: 403 },
  ]) {
    const response = await request.post("/api/owner/local-login", {
      headers: { Origin: attempt.origin },
      form: { ownerGrant: attempt.grant },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(attempt.status);
    expect(response.headers()["set-cookie"]).toBeUndefined();
  }
});

test("verified local OAuth bootstrap unlocks editable CMS, persists a real caption and logout closes access", async ({ page, context }) => {
  test.setTimeout(120_000);
  // This is a synthetic local CI authentication, not a real GitHub login.
  const grant = await page.request.post("/api/owner/local-login", {
    headers: { Origin: bootstrapOrigin },
    form: { ownerGrant: secret },
    maxRedirects: 0,
  });
  expect(grant.status()).toBe(303);
  expect(grant.headers()["location"])
    .toBe(editorOrigin + "/ja/kanri-demo/visual/batch");
  const setCookie = grant.headers()["set-cookie"] || "";
  expect(setCookie).toContain("ms_owner_local_v1=");
  expect(setCookie.toLowerCase()).toContain("httponly");
  expect(setCookie.toLowerCase()).toContain("samesite=strict");
  expect(setCookie.toLowerCase()).toContain("max-age=14400");

  const duplicate = await page.request.post("/api/owner/local-login", {
    headers: { Origin: bootstrapOrigin }, form: { ownerGrant: secret }, maxRedirects: 0,
  });
  expect(duplicate.status()).toBe(403);
  const saved = await context.cookies(editorOrigin);
  expect(saved.some(c => c.name === "ms_owner_local_v1" &&
    c.httpOnly && c.sameSite === "Strict")).toBe(true);

  const result = await page.goto("/ja/kanri-demo/visual/batch");
  expect(result?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "作品の一括管理" })).toBeVisible();
  await expect(page.getByRole("button", { name: "変更前後を比較" })).toBeVisible();
  await expect(page.getByText("12 系列 ／ 178 点")).toBeVisible();
  await expect(page.getByText("本番への送信なし")).toBeVisible();

  // Actual edits and reload happen in this authenticated owner session.
  const caption = page.getByRole("textbox", { name: "キャプション MS-CS-001" });
  await caption.fill("GitHub本人確認済みローカル編集の試験");
  await page.getByRole("button", { name: "一括保存", exact: true }).click();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "キャプション MS-CS-001" }))
    .toHaveValue("GitHub本人確認済みローカル編集の試験");
  await page.getByRole("button", { name: "変更前後を比較" }).click();
  await expect(page.locator('iframe[title="変更前"]')).toHaveCount(1);
  await expect(page.locator('iframe[title="変更後"]')).toHaveCount(1);

  const safe = await page.request.get("/api/owner/cms");
  expect(safe.status()).toBe(200);
  expect((await safe.json()).productionWritesEnabled).toBe(false);
  const publish = await page.request.post("/api/owner/cms/release", {
    headers: { Origin: "https://www.masumishiohara.com" },
    data: { action: "publish", catalog: { projects: [], text: {} } },
  });
  expect(publish.status()).toBe(403);
  await page.screenshot({
    path: "test-results/local-owner-real-cms.png", fullPage: true,
  });

  expect((await page.request.get("/api/owner/local-logout")).status()).toBe(404);
  const logout = await page.request.post("/api/owner/local-logout", {
    headers: { Origin: editorOrigin },
  });
  expect(logout.status()).toBe(200);
  expect((await logout.json()).signedOut).toBe(true);
  await context.addCookies(saved);
  expect((await page.request.get("/api/owner/cms")).status()).toBe(404);
  expect((await page.request.get("/ja/kanri-demo/visual/batch")).status()).toBe(404);
});


test("real browser automatically posts a localhost bootstrap form without putting the credential in its URL", async ({ page }) => {
  test.setTimeout(120_000);
  const bootstrap = createServer((req, res) => {
    if(req.method!=="GET" || req.url!=="/"){
      res.writeHead(404);res.end();return;
    }
    res.writeHead(200,{
      "Content-Type":"text/html; charset=utf-8",
      "Cache-Control":"no-store",
    });
    res.end('<!doctype html><html lang="ja"><meta charset="utf-8">' +
      '<form id="grant" action="' + editorOrigin +
      '/api/owner/local-login" method="post">' +
      '<input type="hidden" name="ownerGrant" value="' + secret + '">' +
      '</form><script>document.getElementById("grant").submit()</script></html>');
  });
  await new Promise((resolve,reject)=>{
    bootstrap.once("error",reject);
    bootstrap.listen(39999,"127.0.0.1",resolve);
  });
  try{
    const response=await page.goto(bootstrapOrigin+"/");
    expect(response?.status()).toBe(200);
    await page.waitForURL(editorOrigin+"/ja/kanri-demo/visual/batch",
      {timeout:45000});
    await expect(page.getByRole("heading",{name:"作品の一括管理"}))
      .toBeVisible();
    expect(page.url()).not.toContain(secret);
    const second = await page.context().newPage();
    await second.goto(editorOrigin + "/ja/kanri-demo/visual/batch");
    await expect(second.getByRole("button", {name:"変更前後を比較"})).toBeEnabled();
    await page.getByRole("button",{
      name:"ローカル管理画面からログアウト",
    }).click();
    await expect(second.getByText("管理室のセッションが終了しました")).toBeVisible();
    await page.waitForURL(editorOrigin+"/",{timeout:15000});
    expect((await page.request.get("/ja/kanri-demo/visual/batch")).status())
      .toBe(404);
  }finally{
    await new Promise(resolve=>bootstrap.close(resolve));
  }
});

test("session expiration locks open tabs and server rejects an unexpired browser cookie", async ({ page }) => {
  const login = await page.request.post("/api/owner/local-login", {
    headers: { Origin: bootstrapOrigin }, form: { ownerGrant: secret }, maxRedirects: 0,
  });
  expect(login.status()).toBe(303);
  await page.goto("/ja/kanri-demo/visual/batch");
  await expect(page.getByText("作品を選ぶか、写真をまとめて追加してください。", {exact:false})).toBeVisible();
  writeFileSync(join(process.env.CMS_TEST_DIR, "active"), String(Date.now()-1));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("管理室のセッションが終了しました")).toBeVisible();
  await expect(page.getByRole("button",{name:"変更前後を比較"})).toHaveCount(0);
  expect((await page.request.get("/api/owner/cms")).status()).toBe(404);
});
