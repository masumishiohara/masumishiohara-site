/**
 * Immutable, optional publication snapshot. This module has NO Sanity network
 * side effects. Only a separate pointer selects the published version.
 */
import { createHash } from "node:crypto";
import type { CmsAssetMap, CmsCatalog } from "./stage-plan";

export const LIVE_POINTER_ID = "cms.live.pointer";
export const RELEASE_PREFIX = "cms.release.v1.";
export const MAX_RELEASE_BYTES = 2_000_000;
export const MAX_RELEASE_WORKS = 2000;
const SOURCE = /^\/gallery\/[a-z0-9-]+\/\d{3,5}\.(?:jpg|jpeg|png|webp)$/i;
const LOCAL = /^local:[a-f0-9]{64}$/;
const ASSET = /^image-([a-zA-Z0-9]+)-(\d+)x(\d+)-(jpg|jpeg|png|webp)$/;
const CDN = /^https:\/\/cdn\.sanity\.io\/images\/2jvxj72p\/production\/[a-zA-Z0-9]+\.(?:jpg|jpeg|png|webp)$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9.-]{0,119}$/;

export type AllowedStaticImages = Record<string, {
  hash: string; width: number; height: number;
}>;
export type ReleaseSnapshot = {
  _id: string; _type: "cmsRelease";
  format: "masumi-cms-release-v1";
  catalogJson: string;
  catalogSha256: string;
  sourceSha256: string;
  projectCount: number;
  workCount: number;
  createdAt: string;
};
export type LivePointer = {
  _id: typeof LIVE_POINTER_ID;
  _type: "cmsLivePointer";
  releaseId: string | null;
  previousReleaseId: string | null;
  updatedAt: string;
  _rev?: string;
};
export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
function text(value: unknown, max: number) {
  return typeof value === "string" && value.length <= max;
}
function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
function validAssetId(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const matches = ASSET.exec(value);
  return !!matches && Number(matches[2]) > 0 && Number(matches[3]) > 0;
}
export function publicAssetUrl(assetId: string): string {
  if (!validAssetId(assetId)) throw Error("SanityアセットIDの形式が不正です。");
  const m = assetId.match(ASSET)!;
  return "https://cdn.sanity.io/images/2jvxj72p/production/" + m[1] + "." + m[4];
}
function validResolvedImage(key: unknown, staticImages: AllowedStaticImages) {
  return typeof key === "string" &&
    (SOURCE.test(key) && !!staticImages[key] || CDN.test(key));
}
function metadataOk(a: { hash: string; width: number; height: number } | undefined) {
  return !!a && /^[a-f0-9]{64}$/.test(a.hash) &&
    Number.isInteger(a.width) && a.width > 0 &&
    Number.isInteger(a.height) && a.height > 0;
}
function assetFor(
  key: string, assets: CmsAssetMap, staticImages: AllowedStaticImages,
): string {
  if (SOURCE.test(key)) {
    if (!metadataOk(staticImages[key]))
      throw Error("実際の静的画像目録にない参照です: " + key);
    return key;
  }
  if (LOCAL.test(key)) {
    const asset = assets[key];
    if (!asset || asset.sha256 !== key.slice(6) ||
      !validAssetId(asset.assetId))
      throw Error("未承認または未照合の新規写真アセットです: " + key.slice(0, 18));
    return publicAssetUrl(asset.assetId);
  }
  throw Error("公開できない画像参照形式です。");
}
export function inspectReleaseCatalog(
  data: CmsCatalog, staticImages: AllowedStaticImages,
  requiredOriginalIds: string[],
): string[] {
  const errors: string[] = [];
  const ids = new Set<string>(), slugs = new Set<string>();
  const seenPhotos = new Map<string, string>();
  let total = 0;
  if (!data || !Array.isArray(data.projects) ||
    !data.text || typeof data.text !== "object" ||
    data.projects.length < 1 || data.projects.length > 200)
    return ["公開用のカタログ構造が不正です。"];
  for (const project of data.projects) {
    if (!project || !SLUG.test(project.slug) || slugs.has(project.slug) ||
      !text(project.code, 90) || !project.code ||
      !text(project.title, 200) || !project.title.trim() ||
      !text(project.jp, 200) || !text(project.statement, 20000) ||
      !text(project.descriptionJa ?? "", 20000) ||
      !Array.isArray(project.works) || !project.works.length) {
      errors.push("シリーズ設定または作品一覧が不正です: " + (project?.slug || "空欄"));
      continue;
    }
    slugs.add(project.slug);
    if (!validResolvedImage(project.heroImage, staticImages)) {
      errors.push("代表画像の参照が不正です: " + project.slug);
    }
    for (const work of project.works) {
      total++;
      if (!work || !ID.test(work.id) || ids.has(work.id) ||
        !text(work.title, 200) || !work.title.trim() ||
        !text(work.titleJa ?? "", 200) ||
        !text(work.statement, 20000) ||
        !text(work.commentJa ?? "", 20000) ||
        !text(work.alt ?? "", 300) ||
        !text(work.altJa ?? "", 300) ||
        work.captionFor !== work.id) {
        errors.push("作品ID・日本語/英語説明の対応が不正です: " + (work?.id || "空欄"));
        continue;
      }
      ids.add(work.id);
      if (!validResolvedImage(work.image, staticImages))
        errors.push("画像が公開可能な場所にありません: " + work.id);
      const seen = seenPhotos.get(work.image);
      if (seen && !work.reuse) errors.push("画像重複の承認がありません: " + seen + " / " + work.id);
      seenPhotos.set(work.image, work.id);
    }
  }
  if (total > MAX_RELEASE_WORKS) errors.push("2000点以上は1回で公開できません。");
  for (const id of requiredOriginalIds) {
    if (!ids.has(id)) errors.push("既存の作品IDを失っています: " + id);
  }
  const pageRules = Object.entries(data.text);
  if (pageRules.length > 100) errors.push("編集対象ページ数の上限を超えました。");
  for (const [path, changes] of pageRules) {
    if (!/^\/[a-z0-9/-]*$/.test(path) ||
      !changes || typeof changes !== "object" || Array.isArray(changes)) {
      errors.push("ページ編集キーが不正です: " + path);
      continue;
    }
    for (const [key, pair] of Object.entries(changes)) {
      if (!key || key.length > 240 || !pair ||
        !text(pair.from, 20000) || !text(pair.to, 20000))
        errors.push("ページ文章データに不備があります: " + path);
    }
  }
  if (total < requiredOriginalIds.length)
    errors.push("既存作品の件数を満たしていません。");
  return errors;
}
export function prepareImmutableRelease({
  catalog, assetMap, staticImages, originalIds, at,
}: {
  catalog: CmsCatalog;
  assetMap: CmsAssetMap;
  staticImages: AllowedStaticImages;
  originalIds: string[];
  at?: string;
}): ReleaseSnapshot {
  if (!catalog || !Array.isArray(catalog.projects) ||
    catalog.projects.length > 200 || !assetMap ||
    typeof assetMap !== "object") throw Error("公開用の入力形式が不正です。");
  // IMPORTANT: Never serialize private/hidden work metadata to a public
  // Sanity document. Also derive the series cover from the current visible
  // first work, not a stale original heroImage path.
  const result = copy(catalog);
  result.projects = result.projects.map((project) => {
    if (!Array.isArray(project.works))
      throw Error("シリーズの画像一覧が不正です。");
    const visibleWorks = project.works.filter((work) => !work.hidden);
    if (!visibleWorks.length) return null;
    const publicProject = { ...project, works: visibleWorks };
    for (const work of publicProject.works) {
      work.image = assetFor(work.image, assetMap, staticImages);
      if (!work.title?.trim())
        throw Error("公開対象作品のタイトルが未入力です: " + work.id);
    }
    publicProject.heroImage = publicProject.works[0].image;
    return publicProject;
  }).filter((p): p is NonNullable<typeof p> => p !== null);
  const errors = inspectReleaseCatalog(result, staticImages, originalIds);
  if (errors.length) throw Error(errors[0]);
  const catalogJson = JSON.stringify(result);
  if (new TextEncoder().encode(catalogJson).length > MAX_RELEASE_BYTES)
    throw Error("公開データが2MBの上限を超えています。");
  const catalogSha256 = sha256(catalogJson);
  const sourceSha256 = sha256(JSON.stringify(catalog));
  return {
    _id: RELEASE_PREFIX + catalogSha256,
    _type: "cmsRelease",
    format: "masumi-cms-release-v1",
    catalogJson,
    catalogSha256, sourceSha256,
    projectCount: result.projects.length,
    workCount: result.projects.reduce((n, p) => n + p.works.length, 0),
    createdAt: at || new Date().toISOString(),
  };
}
export function openVerifiedRelease(
  release: ReleaseSnapshot, staticImages: AllowedStaticImages,
  originalIds: string[],
): CmsCatalog {
  if (release?._type !== "cmsRelease" ||
    release.format !== "masumi-cms-release-v1" ||
    release._id !== RELEASE_PREFIX + release.catalogSha256 ||
    !/^[a-f0-9]{64}$/.test(release.catalogSha256) ||
    typeof release.catalogJson !== "string" ||
    new TextEncoder().encode(release.catalogJson).length > MAX_RELEASE_BYTES ||
    sha256(release.catalogJson) !== release.catalogSha256)
    throw Error("公開版のSHA-256が一致しません。");
  let catalog: CmsCatalog;
  try { catalog = JSON.parse(release.catalogJson); }
  catch { throw Error("公開版の文章データが破損しています。"); }
  const errors = inspectReleaseCatalog(catalog, staticImages, originalIds);
  if (errors.length || catalog.projects.length !== release.projectCount ||
    catalog.projects.reduce((n,p) => n+p.works.length,0) !== release.workCount)
    throw Error("公開版の作品情報・画像対応が不正です。");
  return catalog;
}
