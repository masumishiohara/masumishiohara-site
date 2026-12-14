import { requireEditor } from "../../../../../lib/require-editor";
import originals from "../../../../ja/kanri-demo/visual/batch/inventory.json";
import { workSeries } from "../../../../work-series-data";
import {
  prepareImmutableRelease,
  type ReleaseSnapshot,
} from "../../../../../lib/cms/release-manifest";
import {
  promoteRelease,rollbackRelease,
} from "../../../../../lib/cms/release-service";
import { createOwnerApprovedSanityRepository } from "../../../../../lib/cms/sanity-release-repository";
import { assertOwnerApprovedAssets } from "../../../../../lib/cms/approved-asset-check";
import { createClient } from "next-sanity";
import { isProductionReleaseReady, isReleaseMutationOnCurrentDeployment } from "../../../../../lib/cms/release-write-policy";
import type { CmsCatalog, CmsAssetMap } from "../../../../../lib/cms/stage-plan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const headers = { "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff" };
const originalIds=workSeries.flatMap((p)=>p.works.map((w)=>w.id));
const context={staticImages:originals,originalIds};

/** Publish and rollback are disabled unless the exact production deploy
 * and owner-approved server configuration can be independently verified. */
function enabled() {
  return isProductionReleaseReady();
}
function deny() {
  return Response.json({productionWritesEnabled:false,
    error:"本番公開は所有者の個別承認と専用のProduction設定が完了するまで禁止されています。"},
    {status:403,headers});
}
export async function GET() {
  await requireEditor();
  // Never expose a write token or details of private local drafts.
  if (!enabled()) return Response.json({
    productionWritesEnabled:false,liveSource:"static",
    note:"Sanity本番への公開は停止しています。現在の公開サイトを維持します。",
  },{headers});
  const pointer=await createOwnerApprovedSanityRepository().pointer();
  return Response.json({
    productionWritesEnabled:true,
    deploymentCommit:process.env.VERCEL_GIT_COMMIT_SHA,
    currentReleaseId:pointer?.releaseId??null,
    previousReleaseId:pointer?.previousReleaseId??null,
    revision:pointer?._rev??null,
  },{headers});
}
export async function POST(request:Request) {
  await requireEditor();
  // Fail closed BEFORE reading a possibly private draft body.
  if (!enabled()) return deny();
  if (request.headers.get("origin")!=="https://www.masumishiohara.com" ||
    request.headers.get("x-cms-owner-approval")!=="I-approved-this-exact-release" ||
    !request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({error:"公開操作の認証・同一サイト確認に失敗しました。"},
      {status:403,headers});
  const length=Number(request.headers.get("content-length")??0);
  if (length>2_000_000)
    return Response.json({error:"作品情報が上限を超えています。"},
      {status:413,headers});
  let body:Record<string,unknown>;
  try {
    const raw=await request.text();
    if (new TextEncoder().encode(raw).length>2_000_000)
      return Response.json({error:"リクエストが大きすぎます。"},
        {status:413,headers});
    body=JSON.parse(raw);
  } catch {
    return Response.json({error:"承認した公開データが不正です。"},
      {status:400,headers});
  }
  try {
    // A deployment change invalidates BOTH publication and restoration.
    // Reject before creating a repository or mutating any Sanity documents.
    if ((body.action === "publish" || body.action === "restore") &&
        !isReleaseMutationOnCurrentDeployment(body.action, body.siteCommit))
      return Response.json({error:"管理画面と公開サーバーの版が一致しません。"},
        {status:409,headers});
    const repo=createOwnerApprovedSanityRepository();
    if(body.action==="publish"){
      if(body.backupConfirmed!==true || body.ownerConfirmation!=="publish-exact-revision" ||
        typeof body.approvedSha256!=="string" ||
        !(body.expectedRevision===null ||
          typeof body.expectedRevision==="string"))
        return Response.json({error:"原本バックアップ・対象版・明示的承認の確認が必要です。"},
          {status:403,headers});
      const catalog=body.catalog as CmsCatalog;
      const assetMap=body.assetMap as CmsAssetMap;
      if(!catalog || typeof catalog!=="object" ||
        !assetMap || typeof assetMap!=="object")
        throw Error("カタログまたは画像照合情報がありません。");
      const snapshot=prepareImmutableRelease({
        catalog,assetMap,staticImages:originals,originalIds,
      });
      if(snapshot.catalogSha256!==body.approvedSha256)
        return Response.json({error:"承認時のSHA-256と公開内容が違います。"},
          {status:409,headers});
      // Check asset existence/hash/dimensions in Sanity before *any* write.
      const assetClient=createClient({
        projectId:"2jvxj72p",dataset:"production",
        apiVersion:"2026-03-01",perspective:"published",useCdn:false,
      });
      await assertOwnerApprovedAssets(catalog,assetMap,
        async(id)=>await assetClient.getDocument(id) as any);
      const result=await promoteRelease(repo,context,{
        snapshot: snapshot as ReleaseSnapshot,
        expectedRevision:body.expectedRevision as string|null,
        approvedSha256:snapshot.catalogSha256,
        ownerConfirmation:"publish-exact-revision",
      });
      return Response.json({ok:true,action:"publish",...result},{headers});
    }
    if(body.action==="restore"){
      if(body.ownerConfirmation!=="restore-exact-revision" ||
        !(body.expectedRevision===null || typeof body.expectedRevision==="string") ||
        !(body.targetReleaseId===null || typeof body.targetReleaseId==="string"))
        return Response.json({error:"復元対象と最終承認の確認が必要です。"},
          {status:403,headers});
      const result=await rollbackRelease(repo,context,{
        expectedRevision:body.expectedRevision as string|null,
        targetReleaseId:body.targetReleaseId as string|null,
        ownerConfirmation:"restore-exact-revision",
      });
      return Response.json({ok:true,action:"restore",...result},{headers});
    }
    return Response.json({error:"許可されていない公開操作です。"},
      {status:400,headers});
  } catch (error) {
    // Sanity SDK/provider exceptions may contain internal request metadata.
    // Only expose our own bounded, Japanese validation messages.
    const raw=error instanceof Error?error.message:"";
    const message=raw.length<=180 &&
      /^(公開|復元|作品|写真|画像|別の|未承認|現在|元画像|Sanity上|既存|ページ|シリーズ|この版)/.test(raw)
        ? raw
        : "公開操作を中断しました。現在の公開版を再確認してください。";
    console.error("[cms-release] publication rejected:",error instanceof Error?error.name:"Unknown");
    return Response.json({error:message},{status:409,headers});
  }
}
