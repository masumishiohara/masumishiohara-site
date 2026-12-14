import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "next-sanity";
import { workSeries } from "../../app/work-series-data";
import originalGalleryInventory from "../../app/ja/kanri-demo/visual/batch/inventory.json";
import {
  CMS_PROJECT_ID, CMS_STAGING_MANIFEST_ID, isIsolatedDatasetName, projectSanityDrafts,
  type CmsCatalog, type CmsAssetMap,
} from "./stage-plan";

const API_VERSION = "2026-03-01";
const HISTORY_PREFIX = "cms.stage.history.";
type StageRecord = {
  _id: string;
  _type: "cmsStage";
  _rev?: string;
  batchId: string;
  catalogJson: string;
  imageMapJson: string;
  fingerprint: string;
  projectCount: number;
  workCount: number;
  createdAt: string;
  previousBatchId?: string;
  publishedAt?: string;
};

const prodClient = createClient({
  projectId: CMS_PROJECT_ID, dataset: "production",
  apiVersion: API_VERSION, useCdn: false, perspective: "published",
});

export function getStageCapability() {
  const dataset = process.env.SANITY_CMS_STAGE_DATASET?.trim() || "";
  const configured = !!process.env.SANITY_CMS_STAGE_TOKEN?.trim();
  // Explicit naming policy prevents accidentally targeting any existing live
  // dataset even if an overly privileged token is supplied.
  const safe = isIsolatedDatasetName(dataset);
  return {
    configured: configured && safe,
    dataset: safe ? dataset : null,
    writesDisabledReason: !configured
      ? "Sanityテスト用の書き込みトークンが設定されていません。"
      : !safe
        ? "cms-stage-で始まる専用のSanityテストデータセットを指定してください。"
        : null,
  };
}
function stagingClient() {
  const status = getStageCapability();
  if (!status.configured || !status.dataset) {
    throw Object.assign(new Error(status.writesDisabledReason || "Sanityのテスト環境がありません。"),
      { status: 503 });
  }
  return createClient({
    projectId: CMS_PROJECT_ID, dataset: status.dataset,
    apiVersion: API_VERSION, useCdn: false, perspective: "raw",
    token: process.env.SANITY_CMS_STAGE_TOKEN,
  });
}
function fingerprint(json: string) {
  return createHash("sha256").update(json).digest("hex");
}
export function verifyOriginals(catalog: CmsCatalog): string[] {
  const errors: string[] = [];
  const baseline = new Map(workSeries.flatMap((series) =>
    series.works.map((work) => [work.id, work.image] as const)));
  const current = new Map(catalog.projects.flatMap((series) =>
    series.works.map((work) => [work.id, work.image] as const)));
  for (const [id, oldImage] of baseline) {
    const image = current.get(id);
    if (!image) errors.push("既存作品が欠損しています: " + id);
    else if (image !== oldImage && !/^local:[a-f0-9]{64}$/.test(image))
      errors.push("既存作品の画像差し替えが正規の登録を経ていません: " + id);
  }
  return errors;
}
export function prepareStage(catalog: CmsCatalog, imageMap: CmsAssetMap = {}) {
  const plan = projectSanityDrafts(catalog, imageMap);
  plan.issues.push(...verifyOriginals(catalog));
  if (plan.documents.length > 2400) plan.issues.push("登録件数が上限を超えています。");
  // Every work must have a real, dataset-local Sanity image before we stage
  // or rehearse publishing. A sourcePath-only document is not publication ready.
  const unmapped = [...new Set(catalog.projects.flatMap((series) =>
    series.works.map((work) => work.image)))].filter((key) => !imageMap[key]);
  const missingAssets = [...new Set([...plan.missingAssets, ...unmapped])];
  return {
    ...plan, missingAssets, fingerprint: fingerprint(JSON.stringify(catalog)),
    ready: plan.issues.length === 0 && missingAssets.length === 0,
  };
}
export async function productionAudit() {
  // READ ONLY: public query without a token; never mutates Production.
  try {
    const result = await prodClient.fetch<{
      work: Array<{ _id: string; workId: string }>;
      series: Array<{ _id: string; seriesId: string }>;
    }>("{'work': *[_type == 'work' && !(_id in path('drafts.**'))]{_id,workId}," +
       "'series': *[_type == 'series' && !(_id in path('drafts.**'))]{_id,seriesId}}");
    const baselineIds = new Set(workSeries.flatMap((series) => series.works.map((work) => work.id)));
    const matched = result.work.filter((w) => baselineIds.has(w.workId)).length;
    return {
      available: true, staticSeries: workSeries.length,
      staticWorks: baselineIds.size, sanitySeries: result.series.length,
      sanityWorks: result.work.length, matchedWorkIds: matched,
      missingSanityWorks: baselineIds.size - matched,
      note: "本番Sanityへの読取りのみ。公開サイトの内容は変更していません。",
    };
  } catch (error) {
    return {
      available: false, staticSeries: workSeries.length,
      staticWorks: workSeries.reduce((n,s) => n+s.works.length,0),
      error: error instanceof Error ? error.message.slice(0,180) : "Sanityへ接続できません。",
    };
  }
}
function safeDoc(record: StageRecord) {
  return {
    _id: record._id, _type: "cmsStage" as const,
    batchId: record.batchId, catalogJson: record.catalogJson,
    imageMapJson: record.imageMapJson, fingerprint: record.fingerprint,
    projectCount: record.projectCount, workCount: record.workCount,
    createdAt: record.createdAt, previousBatchId: record.previousBatchId,
    publishedAt: record.publishedAt,
  };
}

export async function stageCatalog(
  catalog: CmsCatalog, imageMap: CmsAssetMap = {}, expectedRev?: string | null,
) {
  const plan = prepareStage(catalog, imageMap);
  if (!plan.ready) {
    const errors = [...plan.issues, ...plan.missingAssets.map((key) => "画像未アップロード: " + key)];
    throw Object.assign(new Error(errors.slice(0,5).join("; ")), { status: 422 });
  }
  const client = stagingClient();
  const current = await client.getDocument<StageRecord>(CMS_STAGING_MANIFEST_ID);
  if ((current?._rev ?? null) !== (expectedRev ?? null)) {
    throw Object.assign(new Error("別タブで更新されています。下書きを再読込してください。"), { status: 409 });
  }
  const assetIds = Object.values(imageMap).map((a) => a.assetId);
  if (assetIds.length) {
    const found = await client.fetch<Array<{ _id: string }>>(
      "*[_id in $ids]{_id}", { ids: [...new Set(assetIds)] },
    );
    const foundSet = new Set(found.map((x) => x._id));
    if (assetIds.some((id) => !foundSet.has(id))) {
      throw Object.assign(new Error("指定された画像アセットが隔離データセットに存在しません。"), { status: 422 });
    }
  }
  const batchId = randomUUID();
  const next: StageRecord = {
    _id: CMS_STAGING_MANIFEST_ID, _type: "cmsStage", batchId,
    createdAt: new Date().toISOString(),
    catalogJson: JSON.stringify(catalog), imageMapJson: JSON.stringify(imageMap),
    fingerprint: plan.fingerprint,
    projectCount: plan.projectCount, workCount: plan.workCount,
    previousBatchId: current?.batchId,
  };
  let tx = client.transaction();
  if (current) {
    tx = tx.create({ ...safeDoc(current), _id: HISTORY_PREFIX + current.batchId });
  }
  for (const document of plan.documents) tx = tx.createOrReplace(document);
  if (current?._rev) {
    const { _id, _type, ...fields } = safeDoc(next);
    tx = tx.patch(CMS_STAGING_MANIFEST_ID, (patch) =>
      patch.ifRevisionId(current._rev!).set(fields));
  } else tx = tx.create(safeDoc(next));

  const result = await tx.commit({ visibility: "sync" });
  return {
    dataset: getStageCapability().dataset,
    batchId, fingerprint: plan.fingerprint, projectCount: plan.projectCount,
    workCount: plan.workCount, revisionId: result.transactionId,
    publishedToProduction: false,
  };
}

export async function stagingStatus() {
  const capability = getStageCapability();
  if (!capability.configured) return { ...capability, current: null, history: [] };
  const client = stagingClient();
  const current = await client.getDocument<StageRecord>(CMS_STAGING_MANIFEST_ID);
  const history = await client.fetch<Array<StageRecord>>(
    "*[_type == \"cmsStage\" && _id in path(\"cms.stage.history.**\")]" +
    " | order(createdAt desc)[0...8]{_id,batchId,createdAt,workCount,projectCount,fingerprint}",
  );
  return {
    ...capability,
    current: current ? {
      batchId: current.batchId, workCount: current.workCount,
      projectCount: current.projectCount, fingerprint: current.fingerprint,
      revision: current._rev, createdAt: current.createdAt,
      publishedAt: current.publishedAt,
    } : null,
    history,
  };
}
export async function loadStagingCatalog() {
  const client = stagingClient();
  const current = await client.getDocument<StageRecord>(CMS_STAGING_MANIFEST_ID);
  if (!current) throw Object.assign(new Error("保存された隔離テスト下書きがありません。"), { status: 404 });
  return {
    catalog: JSON.parse(current.catalogJson) as CmsCatalog,
    imageMap: JSON.parse(current.imageMapJson) as CmsAssetMap,
    revision: current._rev, batchId: current.batchId,
  };
}

// Only a transaction within a non-production dataset. Content Releases are not
// assumed because that is a paid Sanity feature. This does NOT change the live site.
export async function publishStaging(batchId: string, confirmation: string) {
  if (confirmation !== "PUBLISH_TO_ISOLATED_SANITY_DATASET")
    throw Object.assign(new Error("テスト環境への公開確認が必要です。"), { status: 400 });
  const client = stagingClient();
  const current = await client.getDocument<StageRecord>(CMS_STAGING_MANIFEST_ID);
  if (!current || current.batchId !== batchId) {
    throw Object.assign(new Error("下書きが更新されています。再読込してください。"), { status: 409 });
  }
  const catalog = JSON.parse(current.catalogJson) as CmsCatalog;
  const imageMap = JSON.parse(current.imageMapJson) as CmsAssetMap;
  const plan = prepareStage(catalog, imageMap);
  if (!plan.ready) throw Object.assign(new Error("公開前の検証に失敗しました。"), { status: 422 });
  const previous = await client.getDocument<StageRecord>("cms.stage.published");
  let tx = client.transaction();
  if (previous) {
    tx = tx.create({ ...safeDoc(previous), _id: HISTORY_PREFIX + "published-" + previous.batchId });
  }
  for (const doc of plan.documents) {
    tx = tx.createOrReplace({ ...doc, _id: doc._id.replace(/^drafts\./, "") });
  }
  tx = tx.createOrReplace({
    ...safeDoc(current), _id: "cms.stage.published",
    publishedAt: new Date().toISOString(),
  });
  const result = await tx.commit({ visibility: "sync" });
  return {
    dataset: getStageCapability().dataset,
    batchId, transactionId: result.transactionId,
    publishedToIsolatedDataset: true, publishedToProduction: false,
  };
}

export async function restoreStagingHistory(historyId: string, expectedRev?: string | null) {
  if (!/^cms\.stage\.history\.[A-Za-z0-9-]{8,90}$/.test(historyId))
    throw Object.assign(new Error("復元する履歴IDが不正です。"), { status: 400 });
  const client = stagingClient();
  const previous = await client.getDocument<StageRecord>(historyId);
  const current = await client.getDocument<StageRecord>(CMS_STAGING_MANIFEST_ID);
  if (!previous || !current)
    throw Object.assign(new Error("選択された履歴が見つかりません。"), { status: 404 });
  if ((current._rev ?? null) !== (expectedRev ?? null))
    throw Object.assign(new Error("他の操作によって下書きが更新されています。"), { status: 409 });
  const catalog = JSON.parse(previous.catalogJson) as CmsCatalog;
  const imageMap = JSON.parse(previous.imageMapJson) as CmsAssetMap;
  return stageCatalog(catalog, imageMap, current._rev);
}

export async function uploadStagingImage(file: File) {
  const client = stagingClient();
  const MAX_UPLOAD = 32 * 1024 * 1024;
  if (!file || file.size <= 0 || file.size > MAX_UPLOAD ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw Object.assign(new Error("32MB以内のJPEG・PNG・WebPを選択してください。"), { status: 415 });

  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = [137,80,78,71,13,10,26,10].every((n,i) => bytes[i] === n);
  const webp = String.fromCharCode(...bytes.slice(0,4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
  if (!((file.type === "image/jpeg" && jpg) ||
    (file.type === "image/png" && png) ||
    (file.type === "image/webp" && webp)))
    throw Object.assign(new Error("拡張子と画像ファイルの内容が一致しません。"), { status: 415 });

  const content = Buffer.from(await file.arrayBuffer());
  const sha256 = createHash("sha256").update(content).digest("hex");
  const filename = file.name.replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 120) || "photo";
  const asset = await client.assets.upload("image", content, {
    filename, contentType: file.type,
  });
  return {
    assetId: asset._id, sha256, filename, dataset: getStageCapability().dataset,
    publishedToProduction: false,
  };
}


/**
 * Bring an existing published gallery image into the isolated dataset via
 * Sanity's URL import endpoint. The caller can only name a path already in
 * our committed static gallery; it cannot choose a remote host or URL.
 * This avoids piping large original photographs through Vercel Functions.
 * Requires an isolated dataset and explicitly authenticated owner action.
 */
export async function importExistingGalleryAsset(sourcePath: string) {
  const allowed = new Set(workSeries.flatMap((series) =>
    series.works.map((work) => work.image)));
  if (!allowed.has(sourcePath) ||
    !/^\/gallery\/[a-z0-9-]+\/\d{3,5}\.jpg$/.test(sourcePath)) {
    throw Object.assign(new Error("既存作品一覧にない画像は取り込めません。"), { status: 403 });
  }
  const client = stagingClient();
  const dataset = getStageCapability().dataset;
  if (!dataset) throw Object.assign(new Error("テスト環境がありません。"), { status: 503 });
  const input = "https://www.masumishiohara.com" + sourcePath;
  const response = await client.request<{
    document?: { _id?: string; metadata?: { dimensions?: { width?: number; height?: number } } };
  }>({
    method: "POST",
    uri: "/assets/images/" + dataset + "/from-url",
    // Source attribution is an HTTP query parameter in the Sanity Assets API;
    // only url and filename belong in the JSON body.
    query: {
      sourceName: "Masumi Shiohara portfolio static gallery",
      sourceId: sourcePath,
      sourceUrl: input,
    },
    body: {
      url: input,
      filename: sourcePath.split("/").at(-1),
    },
    timeout: 300000,
  });
  const assetId = response.document?._id;
  const assetMatch = assetId?.match(/^image-[A-Za-z0-9]+-(\d+)x(\d+)-(jpg|jpeg|png|webp)$/);
  if (!assetId || !assetMatch) {
    throw Object.assign(new Error("Sanityへの画像登録を確認できません。"), { status: 502 });
  }
  const pixels = { width: Number(assetMatch[1]), height: Number(assetMatch[2]) };
  const expected = originalGalleryInventory[sourcePath as keyof typeof originalGalleryInventory];
  if (!expected || expected.width !== pixels.width || expected.height !== pixels.height) {
    throw Object.assign(new Error("Sanityの画像寸法が元の作品と異なります。"), { status: 422 });
  }
  const dimensions = response.document?.metadata?.dimensions;
  if (dimensions && (dimensions.width !== pixels.width || dimensions.height !== pixels.height)) {
    throw Object.assign(new Error("Sanity画像メタデータの寸法不一致を検出しました。"), { status: 422 });
  }
  return {
    sourcePath, assetId, dimensions: pixels, dataset,
    publishedToProduction: false, source: input,
  };
}
