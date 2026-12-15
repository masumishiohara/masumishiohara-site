/**
 * Pure, server-safe projection of the existing static gallery into Sanity's
 * work / series schemas. Does not call Sanity or modify existing photographs.
 * Production publication must NEVER call these functions directly.
 */
export type CmsImageAsset = {
  assetId: string; sha256?: string; sha1hash?: string;
  size?: number; width?: number; height?: number;
};
export type CmsAssetMap = Record<string, CmsImageAsset>;
export type CmsWork = {
  id: string; title: string; titleJa?: string; statement: string;
  commentJa?: string; alt?: string; altJa?: string; captionFor: string;
  hidden?: boolean; reuse?: boolean; image: string; filename?: string;
};
export type CmsProject = {
  slug: string; code: string; title: string; jp: string; statement: string;
  descriptionJa?: string; heroImage: string; works: CmsWork[];
};
export type CmsCatalog = {
  projects: CmsProject[];
  text: Record<string, Record<string, { from: string; to: string }>>;
};
export type CmsDocument = { _id: string; _type: string; [key: string]: unknown };
export type CmsPlan = {
  documents: CmsDocument[];
  workCount: number;
  projectCount: number;
  warnings: string[];
  missingAssets: string[];
  issues: string[];
  imageMap: CmsAssetMap;
};

export const CMS_PROJECT_ID = "2jvxj72p";
export const CMS_STAGING_MANIFEST_ID = "drafts.cms.stage.manifest";
export function isIsolatedDatasetName(name: string): boolean {
  return /^cms-stage-[a-z0-9-]{3,48}$/.test(name) && name !== "production";
}
const MAX_WORKS = 2000;
const SAFE_PATH = /^\/gallery\/[a-z0-9-]+\/\d{3,5}\.(jpe?g|png|webp)$/i;
const LOCAL_KEY = /^local:[a-f0-9]{64}$/;
const SANITY_IMAGE_ID = /^image-[a-zA-Z0-9]+-\d+x\d+-(jpg|jpeg|png|webp)$/;
const SANITY_DOCUMENT_KEY = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,120}$/;

export function assetKeyIsLocal(image: string): boolean {
  return LOCAL_KEY.test(image);
}
function text(value: unknown, max: number): boolean {
  return typeof value === "string" && value.length <= max;
}
function idForSeries(slug: string) {
  return "cms.series." + slug;
}
function idForWork(id: string) {
  return "cms.work." + id;
}
function validImage(image: unknown) {
  return typeof image === "string" && (SAFE_PATH.test(image) || LOCAL_KEY.test(image));
}
export function projectSanityDrafts(catalog: CmsCatalog, imageMap: CmsAssetMap = {}): CmsPlan {
  const documents: CmsDocument[] = [];
  const warnings: string[] = [];
  const missing = new Set<string>();
  const issues: string[] = [];
  const seenSlugs = new Set<string>();
  const seenIds = new Set<string>();
  const seenImages = new Map<string, string>();
  let workCount = 0;

  if (!catalog || !Array.isArray(catalog.projects) ||
    typeof catalog.text !== "object" || !catalog.text ||
    catalog.projects.length > 200) {
    return { documents, workCount: 0, projectCount: 0, warnings, missingAssets: [], issues: ["カタログの形式が不正です。"], imageMap };
  }
  for (const project of catalog.projects) {
    if (typeof project?.slug !== "string" || !/^[a-z0-9-]{2,120}$/.test(project.slug) ||
      !text(project.code, 128) || !project.code ||
      !text(project.title, 200) || !project.title.trim() ||
      !Array.isArray(project.works) || seenSlugs.has(project.slug)) {
      issues.push("シリーズの識別子・タイトル・作品一覧に不備があります。");
      continue;
    }
    seenSlugs.add(project.slug);
    if (!text(project.jp ?? "", 200) || !text(project.statement ?? "", 20000) ||
      !text(project.descriptionJa ?? "", 20000)) issues.push("シリーズ説明が長すぎます: " + project.slug);

    const seriesId = idForSeries(project.slug);
    documents.push({
      _id: "drafts." + seriesId, _type: "series",
      seriesId: project.code,
      slug: { _type: "slug", current: project.slug },
      titleEn: project.title, titleJa: project.jp || "",
      descriptionEn: project.statement ?? "", descriptionJa: project.descriptionJa ?? "",
      sortOrder: catalog.projects.indexOf(project), published: true,
      coverSourcePath: validImage(project.heroImage) && !assetKeyIsLocal(project.heroImage)
        ? project.heroImage : undefined,
    });

    for (const [position, work] of project.works.entries()) {
      if (++workCount > MAX_WORKS) {
        issues.push("最大作品数2000点を超えています。");
        break;
      }
      if (!work || typeof work.id !== "string" ||
        !SANITY_DOCUMENT_KEY.test(work.id) || seenIds.has(work.id)) {
        issues.push("作品IDの重複・不正: " + (work?.id ?? "空欄"));
        continue;
      }
      seenIds.add(work.id);
      if (!validImage(work.image)) {
        issues.push("画像の参照形式が不正: " + work.id);
        continue;
      }
      if (work.captionFor !== work.id) {
        issues.push("キャプションIDの不一致: " + work.id);
      }
      if (!text(work.title, 200) || !work.title.trim() ||
        !text(work.titleJa ?? "", 200) ||
        !text(work.statement ?? "", 20000) ||
        !text(work.commentJa ?? "", 20000) ||
        !text(work.alt ?? "", 300) || !text(work.altJa ?? "", 300)) {
        issues.push("作品の文字情報が不正: " + work.id);
        continue;
      }
      if (work.hidden !== true && (!work.titleJa || !work.commentJa)) {
        warnings.push("日本語未入力: " + work.id);
      }
      if (seenImages.has(work.image) && !work.reuse) {
        issues.push("画像の重複: " + seenImages.get(work.image) + " / " + work.id);
      } else seenImages.set(work.image, work.id);
      const mapped = imageMap[work.image];
      if (assetKeyIsLocal(work.image) && !mapped) missing.add(work.image);
      if (mapped && !SANITY_IMAGE_ID.test(mapped.assetId)) {
        issues.push("Sanity画像アセットIDが不正: " + work.id);
        continue;
      }
      documents.push({
        _id: "drafts." + idForWork(work.id),
        _type: "work",
        workId: work.id, titleEn: work.title, titleJa: work.titleJa ?? "",
        commentEn: work.statement, commentJa: work.commentJa ?? "",
        altEn: work.alt ?? "", altJa: work.altJa ?? "",
        image: mapped ? { _type: "image", asset: { _type: "reference", _ref: mapped.assetId } } : undefined,
        sourcePath: SAFE_PATH.test(work.image) ? work.image : undefined,
        imageHash: mapped?.sha256 ?? (work.image.startsWith("local:") ? work.image.slice(6) : ""),
        originalImageKey: work.image,
        series: { _type: "reference", _ref: seriesId, _weak: true },
        seriesSlug: project.slug,
        sortOrder: position, published: !work.hidden,
        reuse: !!work.reuse,
        captionFor: work.captionFor,
      });
    }
  }
  if (!workCount) issues.push("作品がありません。");
  if (catalog.projects.length !== seenSlugs.size) issues.push("シリーズ名の重複があります。");
  // Page copy remains intact in the manifest; never auto-translate or overwrite.
  try {
    if (JSON.stringify(catalog).length > 1_500_000) issues.push("下書きデータが大きすぎます。");
  } catch { issues.push("下書きデータをシリアライズできません。"); }
  return {
    documents, workCount, projectCount: seenSlugs.size, warnings,
    missingAssets: [...missing], issues, imageMap,
  };
}
