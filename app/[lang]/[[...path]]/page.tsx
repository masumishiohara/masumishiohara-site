import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Home from "../../page";
import Index from "../../projects/botanical-portraits/page";
import Series from "../../works/[slug]/page";
import { workSeries } from "../../work-series-data";
import { siteConfig } from "../../site-config";
import { localize, phrase } from "../../i18n/public/render";
import { alternatives, gallery, locales, pages } from "../../i18n/locales";

type Props = { params: { lang: string; path?: string[] } };
export const dynamicParams = false;
const additional = locales.filter((l) => l !== "en" && l !== "ja");
export function generateStaticParams() {
  return additional.flatMap((lang) =>
    pages.map((route) => ({
      lang,
      path: route === "/" ? [] : route.slice(1).split("/"),
    })),
  );
}
function resolve({ params }: Props) {
  const route = "/" + (params.path ?? []).join("/");
  if (!additional.includes(params.lang) || !pages.includes(route)) notFound();
  return {
    lang: params.lang,
    route,
    series: workSeries.find((s) => route === "/works/" + s.slug),
  };
}
export function generateMetadata(props: Props): Metadata {
  const { lang, route, series } = resolve(props);
  const languages = alternatives(route, siteConfig.siteUrl);
  const title =
    phrase(
      series?.title ??
        (route === gallery
          ? "Works"
          : "Botanical forms held in silence, precision, and light."),
      lang,
    ) + " | Masumi Shiohara";
  const description = phrase(
    series?.statement ??
      "Twelve bodies of work formed through cultivation, breeding, orchard time, photography, object making, and fruit as artistic material.",
    lang,
  );
  const image =
    series?.heroImage ?? workSeries.find((s) => s.code === "MS-BG")!.heroImage;
  return {
    title,
    description,
    alternates: { canonical: languages[lang], languages },
    openGraph: { title, description, url: languages[lang], images: [image] },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
export default function LocalizedPage(props: Props) {
  const { lang, route, series } = resolve(props);
  const view = series
    ? Series({ params: { slug: series.slug } })
    : route === gallery
      ? Index()
      : Home();
  return localize(view, lang);
}
