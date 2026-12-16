import Series from "../../../works/[slug]/page";
import { workSeries } from "../../../work-series-data";
import { japaneseView } from "../../../i18n/catalog";
import { pageMetadata } from "../../../i18n/metadata";
import { notFound } from "next/navigation";

type Props = { params: Promise<{ slug: string }> };
export function generateStaticParams() {
  return workSeries.map(({slug}) => ({slug}));
}
export async function generateMetadata({params}: Props) {
  const {slug} = await params;
  const series = workSeries.find(item => item.slug === slug);
  if (!series) notFound();
  return pageMetadata("/works/" + slug, series.jp, series.heroImage);
}
export default async function Page(props: Props) {
  return japaneseView(await Series(props));
}
