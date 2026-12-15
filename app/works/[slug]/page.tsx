import SeriesPage from "../SeriesPage";
import { workSeries } from "../../work-series-data";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return workSeries.map((series) => ({ slug: series.slug }));
}

export default function WorkSeriesPage({ params }: { params: { slug: string } }) {
  return SeriesPage({ slug: params.slug, ja: false });
}
