// Run after next build. Only loopback traffic, synthetic encrypted JWTs and
// ephemeral credentials. Never send a test cookie to an external host.
import { chromium } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer, request } from "node:http";
import { once } from "node:events";
import assert from "node:assert/strict";

const host = "www.masumishiohara.com";
const key = randomBytes(32).toString("hex");
const owner = "284662536";
const path = "/ja/kanri-demo/visual/batch";
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start",
  "-H", "127.0.0.1", "-p", "3041"], {
  stdio: "inherit",
  env: { PATH: process.env.PATH, NODE_ENV: "production", VERCEL_ENV: "production",
    NEXTAUTH_URL: "https://" + host, NEXTAUTH_SECRET: key,
    ADMIN_GITHUB_CLIENT_ID: "isolated", ADMIN_GITHUB_CLIENT_SECRET: "isolated",
    NEXT_TELEMETRY_DISABLED: "1" },
});
// Chromium treats loopback as secure. Forward only to the isolated Next app.
const proxy = createServer((req, res) => {
  const upstream = request({ hostname: "127.0.0.1", port: 3041, path: req.url,
    method: req.method, headers: { ...req.headers, host } }, response => {
    res.writeHead(response.statusCode, response.headers);
    response.pipe(res);
  });
  upstream.on("error", () => res.writeHead(502).end());
  req.pipe(upstream);
});
let browser;
try {
  proxy.listen(0, "127.0.0.1");
  await once(proxy, "listening");
  const url = "http://127.0.0.1:" + proxy.address().port;
  for (let i=0; i<60; i++) {
    if (server.exitCode !== null) throw Error("Next server unavailable");
    if ((await fetch(url + "/api/auth/session")).ok) break;
    await new Promise(resolve=>setTimeout(resolve, 500));
  }
  browser = await chromium.launch();
  const context = await browser.newContext({serviceWorkers:"block"});
  await context.route("**/*", route => route.request().url().startsWith(url + "/")
    ? route.continue() : route.abort());
  const page = await context.newPage();
  async function login(sub, maxAge) {
    const value = await encode({ secret:key, token:{sub, ownerGitHubId:owner}, maxAge });
    await context.addCookies([{domain:"127.0.0.1",path:"/", name:"__Secure-next-auth.session-token",
      value, secure:true, httpOnly:true }]);
  }
  async function denied() {
    for (const route of [path, "/api/owner/cms", "/api/owner/cms/release"]) {
      const response = await context.request.get(url+route, {maxRedirects:0});
      assert.equal(response.status(),307);
      assert.match(response.headers().location,/signin.*visual%2Fbatch/);
    }
  }
  await denied();
  await login("284662537", 600);
  await denied();
  await login(owner, -60);
  await denied();
  await login(owner, 600);
  await page.goto(url+path);
  await page.getByText("12 系列 ／ 178 点").waitFor();
  assert.equal((await context.request.get(url+"/api/owner/cms")).status(),200);
  const other = await context.newPage();
  await other.goto(url+path);
  await other.getByRole("button",{name:"管理室からログアウト"}).waitFor();
  await page.getByRole("button",{name:"管理室からログアウト"}).click();
  await page.waitForURL(url+"/");
  await other.getByText("管理室のセッションが終了しました").waitFor();
  await denied();
  console.log("Passed owner JWT, wrong ID, expiry, anonymous, API, signout and tab lock");
} finally {
  server.kill();
  proxy.close();
  proxy.closeAllConnections();
  await browser?.close();
}
