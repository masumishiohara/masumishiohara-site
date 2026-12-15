import type { Catalog, Item, Project, Library } from "./catalog";

export type GalleryChange = {
  kind: "work" | "series" | "page";
  id: string;
  description: string;
  before: unknown;
  after: unknown;
};
export type FreeReleasePlan = {
  format: "masumi-free-release-review-v1";
  preparedAt: string;
  changes: GalleryChange[];
  errorMessages: string[];
  warningMessages: string[];
  originalProjectCount: number;
  updatedProjectCount: number;
  originalWorkCount: number;
  updatedWorkCount: number;
  productionUploadPermitted: false;
};

function works(c: Catalog) {
  return c.projects.flatMap((project) => project.works.map((work, index) =>
    ({ ...work, seriesSlug: project.slug, position: index })));
}
function same(a: unknown, b: unknown) { return JSON.stringify(a) === JSON.stringify(b); }
function workSummary(work: (Item & { seriesSlug: string; position: number }) | undefined) {
  if (!work) return null;
  return {
    id: work.id, titleEn: work.title, titleJa: work.titleJa || "",
    plantNameJa: work.plantNameJa, plantNameEn: work.plantNameEn,
    cultivarNameJa: work.cultivarNameJa, cultivarNameEn: work.cultivarNameEn,
    scientificName: work.scientificName, scientificStyle: work.scientificStyle,
    bookCaptionJa: work.captionJa, bookCaptionEn: work.captionEn,
    captionEn: work.statement, captionJa: work.commentJa || "",
    altEn: work.alt || "", altJa: work.altJa || "",
    imageKey: work.image, hidden: !!work.hidden,
    reuse: !!work.reuse, seriesSlug: work.seriesSlug,
    position: work.position,
  };
}
function projectSummary(project: Project | undefined, index: number) {
  if (!project) return null;
  return {
    slug: project.slug, code: project.code, titleEn: project.title,
    titleJa: project.jp, statementEn: project.statement,
    statementJa: project.descriptionJa || "", position: index,
  };
}
/**
 * Data stays entirely in the browser. This is a *review* package, not an
 * upload manifest or a proof of authorization for public distribution.
 */
export function makeFreeReleasePlan(
  baseline: Catalog, edited: Catalog,
  errors: string[] = [], warnings: string[] = [],
): FreeReleasePlan {
  const changes: GalleryChange[] = [];
  const existing = new Map(works(baseline).map((work) => [work.id, work]));
  const next = new Map(works(edited).map((work) => [work.id, work]));
  for (const [id, work] of next) {
    const before = workSummary(existing.get(id));
    const after = workSummary(work);
    if (!same(before, after))
      changes.push({ kind: "work", id,
        description: before ? "作品情報・画像・掲載位置の変更" : "新しい作品",
        before, after });
  }
  for (const [id, work] of existing) {
    if (!next.has(id)) changes.push({
      kind: "work", id, description: "既存作品の欠損（公開禁止）",
      before: workSummary(work), after: null,
    });
  }
  const oldProjects = new Map(baseline.projects.map((p, index) => [p.slug, { p, index }]));
  const newProjects = new Map(edited.projects.map((p, index) => [p.slug, { p, index }]));
  for (const [id, { p, index }] of newProjects) {
    const previous = oldProjects.get(id);
    const before = projectSummary(previous?.p, previous?.index ?? -1);
    const after = projectSummary(p, index);
    if (!same(before, after)) changes.push({
      kind: "series", id,
      description: previous ? "シリーズ情報・順序の変更" : "新しいプロジェクト",
      before, after,
    });
  }
  for (const [id, { p, index }] of oldProjects) {
    if (!newProjects.has(id)) changes.push({
      kind: "series", id, description: "既存シリーズの欠損（公開禁止）",
      before: projectSummary(p, index), after: null,
    });
  }
  const oldPages = baseline.text || {};
  const newPages = edited.text || {};
  for (const path of new Set([...Object.keys(oldPages), ...Object.keys(newPages)])) {
    const before = oldPages[path] || {};
    const after = newPages[path] || {};
    if (!same(before, after)) changes.push({
      kind: "page", id: path, description: "ページ内の文章変更", before, after,
    });
  }
  const errorMessages = [...errors];
  if (changes.some((change) => change.after === null))
    errorMessages.push("既存の作品またはシリーズの欠損を検出しました。");
  const beforeWorks = works(baseline).length;
  const afterWorks = works(edited).length;
  return {
    format: "masumi-free-release-review-v1",
    preparedAt: new Date().toISOString(), changes,
    errorMessages, warningMessages: warnings,
    originalProjectCount: baseline.projects.length,
    updatedProjectCount: edited.projects.length,
    originalWorkCount: beforeWorks, updatedWorkCount: afterWorks,
    productionUploadPermitted: false,
  };
}
