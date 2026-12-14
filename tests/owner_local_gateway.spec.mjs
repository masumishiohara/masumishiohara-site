import { test, expect } from "@playwright/test";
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

test("verified local OAuth bootstrap unlocks live CMS with HttpOnly cookie, then logout closes access", async ({ page, context }) => {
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

  const saved = await context.cookies(editorOrigin);
  expect(saved.some(c => c.name === "ms_owner_local_v1" &&
    c.httpOnly && c.sameSite === "Strict")).toBe(true);

  const result = await page.goto("/ja/kanri-demo/visual/batch");
  expect(result?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "作品の一括管理" })).toBeVisible();
  await expect(page.getByRole("button", { name: "変更前後を比較" })).toBeVisible();
  await expect(page.getByText("12 系列 ／ 178 点")).toBeVisible();
  await expect(page.getByText("本番への送信なし")).toBeVisible();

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
  expect((await page.request.get("/ja/kanri-demo/visual/batch")).status()).toBe(404);
});
