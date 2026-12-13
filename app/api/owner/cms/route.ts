import { requireEditor } from "../../../../lib/require-editor";
import {
  getStageCapability, importExistingGalleryAsset, loadStagingCatalog, prepareStage, productionAudit,
  publishStaging, restoreStagingHistory, stageCatalog, stagingStatus,
} from "../../../../lib/cms/sanity-stage-service";
import type { CmsCatalog, CmsAssetMap } from "../../../../lib/cms/stage-plan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const MAX_BODY = 2 * 1024 * 1024;

function reject(error: unknown) {
  const status = typeof error === "object" && error && "status" in error &&
    typeof error.status === "number" ? error.status : 500;
  const message = error instanceof Error ? error.message : "管理データの処理に失敗しました。";
  return Response.json({ error: message.slice(0, 500) }, { status, headers });
}
function verifyOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  // Next.js local development may normalize req.url to localhost while the
  // browser connects to 127.0.0.1. Compare the actual Host header instead.
  if (!origin || !host || new URL(origin).host !== host ||
    new URL(origin).protocol !== new URL(req.url).protocol ||
    req.headers.get("x-cms-action") !== "1") {
    throw Object.assign(new Error("認証された管理画面から操作してください。"), { status: 403 });
  }
}
export async function GET(req: Request) {
  await requireEditor();
  try {
    const what = new URL(req.url).searchParams.get("view") || "status";
    if (what === "audit") return Response.json(await productionAudit(), { headers });
    if (what === "load") return Response.json(await loadStagingCatalog(), { headers });
    if (what === "status") return Response.json(await stagingStatus(), { headers });
    return Response.json({ error: "不明な照会内容です。" }, { status: 400, headers });
  } catch (error) { return reject(error); }
}
export async function POST(req: Request) {
  await requireEditor();
  try {
    verifyOrigin(req);
    const size = Number(req.headers.get("content-length") ?? 0);
    if (size > MAX_BODY) throw Object.assign(new Error("送信データが大きすぎます。"), { status: 413 });
    const raw = await req.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_BODY)
      throw Object.assign(new Error("送信データが大きすぎます。"), { status: 413 });
    const body = JSON.parse(raw) as {
      action: string;
      catalog?: CmsCatalog;
      imageMap?: CmsAssetMap;
      expectedRev?: string | null;
      batchId?: string;
      confirmation?: string;
      historyId?: string;
      sourcePath?: string;
    };
    if (body.action === "dryRun") {
      if (!body.catalog) throw Object.assign(new Error("カタログがありません。"), { status: 400 });
      const report = prepareStage(body.catalog, body.imageMap || {});
      return Response.json({
        ready: report.ready, projectCount: report.projectCount,
        workCount: report.workCount, documentCount: report.documents.length,
        fingerprint: report.fingerprint, issues: report.issues,
        missingAssets: report.missingAssets,
        warnings: report.warnings.slice(0, 25),
        capability: getStageCapability(),
      }, { headers });
    }
    if (body.action === "importExistingAsset" && body.sourcePath) {
      return Response.json(await importExistingGalleryAsset(body.sourcePath), { headers });
    }
    if (body.action === "stage" && body.catalog) {
      return Response.json(await stageCatalog(
        body.catalog, body.imageMap || {}, body.expectedRev,
      ), { headers });
    }
    if (body.action === "publishTest" && body.batchId && body.confirmation) {
      return Response.json(await publishStaging(body.batchId, body.confirmation), { headers });
    }
    if (body.action === "restore" && body.historyId) {
      return Response.json(await restoreStagingHistory(
        body.historyId, body.expectedRev,
      ), { headers });
    }
    return Response.json({ error: "許可されていない操作です。" }, { status: 400, headers });
  } catch (error) { return reject(error); }
}
