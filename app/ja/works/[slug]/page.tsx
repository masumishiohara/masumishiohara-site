import Series from "../../../works/[slug]/page";
import { workSeries } from "../../../work-series-data";
import { japaneseView } from "../../../i18n/catalog";
import { pageMetadata } from "../../../i18n/metadata";
import { notFound } from "next/navigation";

type Props = { params: { slug: string } };
export function generateStaticParams() {
  return workSeries.map(({slug}) => ({slug}));
}
export function generateMetadata({params}: Props) {
  const series = workSeries.find(item => item.slug === params.slug);
  if (!series) notFound();
  return pageMetadata("/works/" + params.slug, series.jp, series.heroImage);
}
export default function Page(props: Props) {
  return japaneseView(Series(props));
}
