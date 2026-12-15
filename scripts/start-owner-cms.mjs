#!/usr/bin/env node
/**
 * Windows owner-only local CMS:
 * 1) verify GitHub numeric identity through gh OAuth
 * 2) start Next.js bound ONLY to 127.0.0.1
 * 3) issue a short-lived owner HttpOnly cookie using a one-time POST form
 *
 * Production, Preview, Sanity writes, and paid resources are never enabled.
 */
import { randomBytes, createHash } from "node:crypto";
import { createServer, request as httpRequest } from "node:http";
import { connect } from "node:net";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";

const OWNER_ID = "284662536";
const HOST = "127.0.0.1", PORT = 3015;
const SITE = "http://" + HOST + ":" + PORT;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function info(s) { process.stdout.write("[作品管理室] " + s + "\n"); }
function fatal(s) { process.stderr.write("[作品管理室] " + s + "\n"); process.exit(1); }

function verifyOwner() {
  if (process.platform !== "win32" && process.env.CMS_LOCAL_TEST !== "1")
    fatal("この起動ツールはWindows Chrome向けです。");
  if (Number(process.versions.node.split(".")[0]) < 20)
    fatal("Node.js 20以降のLTSをインストールしてください。");
  if (!existsSync(join(ROOT, "app/ja/kanri-demo/visual/batch/Gallery.tsx")) ||
      !existsSync(join(ROOT, "package-lock.json")))
    fatal("作品管理システムのGitHub開発ブランチを確認できません。");
  let actual = "";
  try {
    actual = execFileSync("gh", [
      "api", "--hostname", "github.com", "user", "--jq", ".id",
    ], {
      encoding: "utf8", timeout: 20000, windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    fatal("GitHubのログインを確認できません。起動用cmdからログインしてください。");
  }
  if (actual !== OWNER_ID)
    fatal("認証したGitHubアカウントがサイトの所有者ではありません。");
  info("GitHub OAuthで所有者本人を確認しました。");
}
function installPackagesIfNeeded() {
  const stamp = createHash("sha256")
    .update(readFileSync(join(ROOT, "package-lock.json"))).digest("hex");
  const folder = join(process.env.LOCALAPPDATA ||
    join(homedir(), "AppData", "Local"), "MasumiShioharaCMS");
  mkdirSync(folder, { recursive: true });
  const marker = join(folder, "npm-lock-sha256");
  const bin = join(ROOT, "node_modules", "next", "dist", "bin", "next");
  if (existsSync(bin)) {
    try { if (readFileSync(marker, "utf8").trim() === stamp) return bin; }
    catch {}
  }
  info("管理画面に必要な無料ソフトを準備しています。");
  const isWindows = process.platform === "win32";
  const processResult = spawnSync(isWindows ? "cmd.exe" : "npm",
    isWindows ? ["/d", "/s", "/c", "npm ci --no-audit --no-fund"]
      : ["ci", "--no-audit", "--no-fund"],
    { cwd: ROOT, stdio: "inherit", shell: false, windowsHide: false });
  if (processResult.status !== 0 || !existsSync(bin))
    fatal("依存ソフトの準備に失敗しました。");
  writeFileSync(marker, stamp + "\n", "utf8");
  return bin;
}
function isPortUsed() {
  return new Promise(resolve => {
    const socket = connect({ host: HOST, port: PORT });
    socket.on("connect", () => {socket.destroy();resolve(true);});
    socket.on("error", () => resolve(false));
    socket.setTimeout(1200, () => {socket.destroy();resolve(false);});
  });
}
async function bootServer(secret) {
  let served = false;
  const server = createServer((req, response) => {
    const isRoot = req.method === "GET" && req.url === "/";
    const correctHost = req.headers.host === HOST + ":" + server.address().port;
    if (served || !isRoot || !correctHost) {
      response.writeHead(404, {"Cache-Control":"no-store"});
      response.end();
      return;
    }
    // No credential ever appears in a URL, browser history, or Next.js logs.
    served = true;
    const form = '<!doctype html><html lang="ja"><meta charset="utf-8">' +
      '<title>作品管理室へ安全に接続</title>' +
      '<style>body{font:18px/1.7 system-ui;max-width:660px;margin:10vh auto;color:#204c3c}</style>' +
      '<h1>作品管理室に接続しています</h1>' +
      '<p>GitHubの所有者認証を確認しました。</p>' +
      '<form id="grant" method="post" action="' + SITE +
      '/api/owner/local-login"><input type="hidden" name="ownerGrant" value="' +
      secret + '"><noscript><button type="submit">管理画面を開く</button></noscript></form>' +
      '<script>document.getElementById("grant").submit()</script></html>';
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      // The bootstrap URL is token-free. Retain the real Origin header on
      // a same-site Chrome POST; no-referrer would turn Origin into "null".
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action " + SITE + "; base-uri 'none'",
    });
    response.end(form);
    // Serve the one-time grant form once, then close the bootstrap port.
    setTimeout(() => server.close(), 1200).unref();
  });
  await new Promise((ok, fail) => {
    server.once("error", fail);
    server.listen(0, HOST, ok);
  });
  return {
    server,
    origin: "http://" + HOST + ":" + server.address().port,
  };
}
async function waitForReady(child) {
  for (let i = 0; i < 180; i++) {
    if (child.exitCode !== null)
      fatal("管理画面の起動に失敗しました。画面のログを確認してください。");
    try {
      const status = await new Promise((ok, fail) => {
        const q = httpRequest(SITE + "/", {
          method: "GET", timeout: 2500,
        }, reply => {
          reply.resume();
          reply.on("end", () => ok(reply.statusCode));
        });
        q.on("error", fail);
        q.on("timeout", () => q.destroy(Error("timeout")));
        q.end();
      });
      if (status === 200) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  fatal("ローカル管理画面が応答しませんでした。");
}
function chromeOpen(url) {
  if (process.platform === "win32") {
    const candidates = [
      join(process.env.PROGRAMFILES || "C:\\Program Files",
        "Google", "Chrome", "Application", "chrome.exe"),
      join(process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)",
        "Google", "Chrome", "Application", "chrome.exe"),
      join(process.env.LOCALAPPDATA || "",
        "Google", "Chrome", "Application", "chrome.exe"),
    ];
    const installed = candidates.find(p => existsSync(p));
    if (installed) {
      spawn(installed, ["--new-window", url],
        { detached: true, stdio: "ignore" }).unref();
      return;
    }
    spawn("cmd.exe", ["/d","/s","/c",'start "" "' + url + '"'],
      {stdio:"ignore",windowsHide:true}).unref();
    return;
  }
  info("ローカル確認URL：" + url);
}
async function main() {
  verifyOwner();
  if (await isPortUsed())
    fatal("ポート3015が使用中です。別の管理画面を閉じてください。");
  const nextBin = installPackagesIfNeeded();
  const secret = randomBytes(32).toString("hex");
  // The one-time form credential is independent of the HttpOnly cookie key.
  const grant = randomBytes(32).toString("hex");
  const boot = await bootServer(grant);
  let commit = "local-development";
  try {
    commit = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: ROOT, encoding: "utf8", timeout: 10000,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {}
  const sessionDir = mkdtempSync(join(tmpdir(), "masumi-session-"));
  process.once("exit", () => rmSync(sessionDir, { recursive: true, force: true }));
  writeFileSync(join(sessionDir, "pending"), "", { flag: "wx" });
  const env = {
    ...process.env,
    CMS_LOCAL_SESSION_DIR: sessionDir,
    NODE_ENV: "development",
    NEXT_TELEMETRY_DISABLED: "1",
    CMS_LOCAL_OWNER_MODE: "github-cli-verified",
    CMS_LOCAL_OWNER_GITHUB_ID: OWNER_ID,
    CMS_LOCAL_OWNER_SECRET: secret,
    CMS_LOCAL_GRANT_HASH: createHash("sha256").update(grant).digest("hex"),
    CMS_LOCAL_OWNER_PORT: String(PORT),
    CMS_LOCAL_BOOT_ORIGIN: boot.origin,
    CMS_SANITY_RELEASE_WRITES: "disabled",
    CMS_SITE_RELEASE_SOURCE: "static",
    NEXT_PUBLIC_CMS_SANITY_DIRECT_ASSETS: "disabled",
    VERCEL_GIT_COMMIT_SHA: commit,
  };
  for (const key of [
    "VERCEL", "VERCEL_ENV", "NEXTAUTH_SECRET", "NEXTAUTH_URL",
    "ADMIN_GITHUB_CLIENT_ID", "ADMIN_GITHUB_CLIENT_SECRET",
    "SANITY_CMS_RELEASE_TOKEN", "SANITY_WRITE_TOKEN",
    "GH_TOKEN", "GITHUB_TOKEN",
  ]) delete env[key];
  const child = spawn(process.execPath, [
    nextBin, "dev", "-H", HOST, "-p", String(PORT),
  ], {cwd:ROOT,env,stdio:"inherit",shell:false});
  function cleanup() {
    try { boot.server.close(); } catch {}
    if (child.exitCode === null && child.pid) {
      if (process.platform === "win32")
        spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"],
          {stdio:"ignore",windowsHide:true});
      else child.kill("SIGTERM");
    }
  }
  process.once("SIGINT", cleanup);
  process.once("SIGTERM", cleanup);
  process.once("exit", cleanup);
  await waitForReady(child);
  info("本番書込みを禁止したローカル管理画面が起動しました。");
  info("編集URL：" + SITE + "/ja/kanri-demo/visual/batch");
  chromeOpen(boot.origin + "/");
  info("このウィンドウを閉じるとローカル管理画面も終了します。");
  await new Promise(ok => child.once("exit", ok));
}
main().catch(e => fatal(e instanceof Error ? e.message : "起動に失敗しました。"));
