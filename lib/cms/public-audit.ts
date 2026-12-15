import "server-only";
import { createClient } from "next-sanity";
import { workSeries } from "../../app/work-series-data";

const sanity = createClient({
  projectId: "2jvxj72p",
  dataset: "production",
  apiVersion: "2026-03-01",
  perspective: "published",
  useCdn: false, timeout: 8000, maxRetries: 0,
});

export async function productionAudit() {
  try {
    // Public, read-only aggregation: no private draft and no write token.
    const counts = await sanity.fetch<{
      series: Array<{ _id: string; seriesId: string }>;
      works: Array<{ _id: string; workId: string }>;
    }>(`{
      "series": *[_type == "series" && !(_id in path("drafts.**"))]{_id,seriesId},
      "works": *[_type == "work" && !(_id in path("drafts.**"))]{_id,workId}
    }`, {}, {signal: AbortSignal.timeout(9000)});
    const originalIds = new Set(workSeries.flatMap((s) => s.works.map((w) => w.id)));
    const matched = counts.works.filter((w) => originalIds.has(w.workId)).length;
    return {
      available: true, staticSeries: workSeries.length,
      staticWorks: originalIds.size,
      sanitySeries: counts.series.length,
      sanityWorks: counts.works.length,
      matchedWorkIds: matched,
      missingSanityWorks: originalIds.size - matched,
      note: "Sanity Freeの公開済みデータを読み取っただけです。",
    };
  } catch {
    return {
      available: false, staticSeries: workSeries.length,
      staticWorks: workSeries.reduce((sum,s) => sum+s.works.length, 0),
      error: "公開Sanityの読取に失敗しました。",
    };
  }
}
