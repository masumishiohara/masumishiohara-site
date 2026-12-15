import type { WorkItem, WorkSeries } from "../../app/work-series-data";
import type { CmsCatalog, CmsWork } from "./stage-plan";

/**
 * Only published works may reach the public gallery. Preserve the owner's
 * Japanese/English metadata and explicitly approved alt text; never transmit
 * local filenames, receipt data, or other editor-only fields.
 * This module is pure so the public path can be regression-tested without
 * credentials, Sanity or a deployed site.
 */
function publicWork(work: CmsWork): WorkItem {
  return {
    id: work.id,
    title: work.title,
    image: work.image,
    statement: work.statement,
    ...(typeof work.titleJa === "string" ? { titleJa: work.titleJa } : {}),
    ...(typeof work.commentJa === "string" ? { commentJa: work.commentJa } : {}),
    ...(typeof work.alt === "string" ? { alt: work.alt } : {}),
    ...(typeof work.altJa === "string" ? { altJa: work.altJa } : {}),
  };
}

export function projectApprovedPublicSeries(catalog: CmsCatalog): WorkSeries[] {
  return catalog.projects.flatMap((project) => {
    const works = project.works.filter((work) => !work.hidden).map(publicWork);
    if (!works.length) return [];
    const result: WorkSeries = {
      slug: project.slug,
      code: project.code,
      title: project.title,
      jp: project.jp,
      statement: project.statement,
      // A series must not point to a hidden or deleted first image.
      heroImage: works[0].image,
      works,
      ...(typeof project.descriptionJa === "string"
        ? { descriptionJa: project.descriptionJa } : {}),
    };
    return [result];
  });
}
