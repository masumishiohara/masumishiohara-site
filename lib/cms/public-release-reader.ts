import "server-only";
import { createClient } from "next-sanity";
import originals from "../../app/ja/kanri-demo/visual/batch/inventory.json";
import { workSeries, type WorkSeries } from "../../app/work-series-data";
import {
  LIVE_POINTER_ID, openVerifiedRelease,
  type LivePointer, type ReleaseSnapshot,
} from "./release-manifest";
import type { CmsCatalog } from "./stage-plan";

// The old 12-series/178-photo site remains the unconditional default.
// Enabling this feature requires a separate owner-approved deployment.
const originalIds = workSeries.flatMap((p) => p.works.map((w) => w.id));
type PublicReader = {
  getDocument<T>(id: string): Promise<T | undefined>;
};

/** Pure adapter so fake public pointers can be tested without Sanity calls. */
export async function readReleaseOrBaseline(reader: PublicReader):
  Promise<{ source: "static" | "sanity"; series: WorkSeries[]; text: CmsCatalog["text"] }> {
  const fallback = { source: "static" as const, series: workSeries, text: {} };
  const pointer = await reader.getDocument<LivePointer>(LIVE_POINTER_ID);
  if (!pointer || pointer.releaseId === null) return fallback;
  if (!/^cms\.release\.v1\.[a-f0-9]{64}$/.test(pointer.releaseId))
    throw Error("Sanity公開版IDの形式が不正です。");
  const snapshot = await reader.getDocument<ReleaseSnapshot>(pointer.releaseId);
  if (!snapshot || snapshot._id !== pointer.releaseId) throw Error("公開版の写真・文章データが見つかりません。");
  const data = openVerifiedRelease(snapshot, originals, originalIds);
  const series = data.projects.map((p): WorkSeries | null => {
    const works = p.works.filter((w) => !w.hidden).map((w) => ({
      id: w.id, title: w.title, image: w.image, statement: w.statement,
    }));
    if (!works.length) return null;
    return {
      slug: p.slug, code: p.code, title: p.title, jp: p.jp,
      statement: p.statement, heroImage: p.heroImage, works,
    };
  }).filter((p): p is WorkSeries => !!p);
  if (!series.length) throw Error("公開できるシリーズがありません。");
  return { source: "sanity", series, text: data.text };
}

export async function getApprovedPublicCatalog() {
  if (process.env.CMS_SITE_RELEASE_SOURCE !== "sanity-release-pointer")
    return { source: "static" as const, series: workSeries, text: {} };
  try {
    const sanity = createClient({
      projectId: "2jvxj72p", dataset: "production",
      apiVersion: "2026-03-01", perspective: "published",
      useCdn: false,
    });
    return await readReleaseOrBaseline(sanity);
  } catch (error) {
    // A corrupted/missing snapshot must not take the public site offline.
    // Keep failure details out of responses. Operators should see a generic
    // error in server logs and recover the pointer from the owner dashboard.
    console.error("[cms-release] Invalid approved snapshot; serving known static works.");
    return { source: "static" as const, series: workSeries, text: {} };
  }
}
export async function getApprovedWorkSeries() {
  return (await getApprovedPublicCatalog()).series;
}
