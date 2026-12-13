import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "next-sanity";
import { workSeries } from "../../app/work-series-data";
import {
  CMS_PROJECT_ID, CMS_STAGING_MANIFEST_ID, projectSanityDrafts,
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
  const safe = /^[a-z][a-z0-9_-]{1,63}$/.test(dataset) &&
    dataset !== "production" && dataset !== "production-copy";
  return {
    configured: configured && safe,
    dataset: safe ? dataset : null,
    writesDisabledReason: !configured
      ? "Sanityテスト用の書き込みトークンが設定されていません。"
      : !safe
        ? "本番と別のSanityデータセットを指定してください。"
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
  return {
    ...plan, fingerprint: fingerprint(JSON.stringify(catalog)),
    ready: plan.issues.length === 0 && plan.missingAssets.length === 0,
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
