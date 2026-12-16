import View0 from "../../about/page";
import View1 from "../../acquisitions/page";
import View2 from "../../archive/page";
import View3 from "../../collaborations/page";
import View4 from "../../contact/page";
import View5 from "../../conversations/page";
import View6 from "../../curatorial/page";
import View7 from "../../dossier/page";
import View8 from "../../editorial/page";
import View9 from "../../exhibitions/page";
import View10 from "../../framing-study/page";
import View11 from "../../information/page";
import View12 from "../../philosophy/page";
import View13 from "../../press/page";
import View14 from "../../private-preview/page";
import View15 from "../../process/page";
import View16 from "../../projects/archive/page";
import View19 from "../../projects/cabinet/page";
import View20 from "../../projects/farm/page";
import View22 from "../../projects/object-works/page";
import View23 from "../../projects/portrait-of-fruits/page";
import View26 from "../../publications/page";
import View27 from "../../rooms/page";
import View28 from "../../space/page";
import ProjectView from "../../projects/[slug]/ProjectView";
import botany from "../../i18n/botany.json";
const views: Record<string, () => React.ReactNode> = {
  "/about": View0,
  "/acquisitions": View1,
  "/archive": View2,
  "/collaborations": View3,
  "/contact": View4,
  "/conversations": View5,
  "/curatorial": View6,
  "/dossier": View7,
  "/editorial": View8,
  "/exhibitions": View9,
  "/framing-study": View10,
  "/information": View11,
  "/philosophy": View12,
  "/press": View13,
  "/private-preview": View14,
  "/process": View15,
  "/projects/archive": View16,
  "/projects/cabinet": View19,
  "/projects/farm": View20,
  "/projects/object-works": View22,
  "/projects/portrait-of-fruits": View23,
  "/publications": View26,
  "/rooms": View27,
  "/space": View28,
};
const titles: Record<string, string[]> = {
  "/about": [
    "A practice of cultivation, image, and material transformation.",
    "A practice of cultivation, image, and material transformation.",
  ],
  "/acquisitions": [
    "A discreet route for artwork and portfolio enquiries.",
    "For collector, gallery, advisor, and acquisition-related conversations, begin with a specific work series and a concise description of the intended context.",
  ],
  "/archive": [
    "A compact index for fast professional review.",
    "The archive collects the public series paths into a more concise format for editors, curators, collectors, advisors, and project teams who need a clear overview before opening individual portfolio pages.",
  ],
  "/collaborations": [
    "Botanical work for refined project and cultural contexts.",
    "This route is for maison, editorial, cultural, exhibition, and installation enquiries where Masumi Shiohara's botanical work may function as image, material reference, object language, or visual atmosphere.",
  ],
  "/contact": [
    "Editorial, curatorial, maison, and project enquiries.",
    "For exhibitions, publications, collaborations, image requests, and artwork-related enquiries, please send a concise message with the relevant series or work page.",
  ],
  "/conversations": [
    "CONVERSATIONS",
    "Curatorial dialogue, editorial exchange, institutional research, and spatial studies.",
  ],
  "/curatorial": [
    "A practice held between cultivation, image, and material memory.",
    "A practice held between cultivation, image, and material memory.",
  ],
  "/dossier": [
    "A short route for editors, curators, collectors, and maison teams.",
    "A short route for editors, curators, collectors, and maison teams.",
  ],
  "/editorial": [
    "A quiet route for publication, maison, and curatorial review.",
    "A quiet route for publication, maison, and curatorial review.",
  ],
  "/exhibitions": [
    "Exhibition records and project archive.",
    "This page is the public CV and archive area for Masumi Shiohara. It is prepared to hold exhibitions, publications, project records, texts, and related activity while keeping the primary portfolio path focused on Works.",
  ],
  "/framing-study": [
    "FRAMING",
    "Framing studies will be developed as a future section. The current site prioritizes the works and artistic identity of Masumi Shiohara.",
  ],
  "/information": [
    "Viewing, enquiry, image-use, and press guidance.",
    "This page gives visitors a clear route through the portfolio and sets a consistent format for professional enquiries. It supports curators, editors, collectors, collaborators, and project partners with a clear direct contact route.",
  ],
  "/philosophy": [
    "ABOUT",
    "Masumi Shiohara’s philosophy is now presented through the About page, where cultivation, breeding, fruit, and photographic form are treated as one artistic practice.",
  ],
  "/press": [
    "Editorial and image-use requests with precise references.",
    "This page gives editors, writers, curators, maisons, and institutions a refined route for image, press, and publication requests. It keeps permissions, credit, and work references explicit before production deadlines begin.",
  ],
  "/private-preview": [
    "PRIVATE PREVIEW",
    "Selected studies, installation materials, archival works, and curatorial presentations may be shared privately with galleries, editors, institutions, and collectors.",
  ],
  "/process": [
    "From cultivation to image, the work keeps the trace of handling.",
    "From cultivation to image, the work keeps the trace of handling.",
  ],
  "/projects/archive": [
    "Archive",
    "Breeding records, agricultural memory, vanished cultivars, and cultivated time.",
  ],
  "/projects/breeding-archive": [
    "Breeding Archive",
    "Selection, disappearance, and record preserved as cultivated history.",
  ],
  "/projects/cabinet": [
    "Cabinet",
    "Reserved works, future series, material studies, and works outside the main sequence.",
  ],
  "/projects/farm": [
    "Farm",
    "The origin of cultivation, labor, seasons, breeding, and the field from which the works emerge.",
  ],
  "/projects/growth-process": [
    "Growth Process",
    "Seasonal transformation shaped by cultivation, climate, and time.",
  ],
  "/projects/object-works": [
    "Object Works",
    "Canvas objects, monochrome forms, vellum works, and material studies.",
  ],
  "/projects/portrait-of-fruits": [
    "Portrait of Fruits",
    "Human presence represented through cultivated fruits, symbolic forms, and object-like arrangements.",
  ],
  "/projects/sculptural-fruit": [
    "Sculptural Fruit",
    "These works emerge through deliberate intervention in the growth of fruit. The final image preserves a form suspended between sculpture, botanical specimen, and photographic object.",
  ],
  "/projects/vellum-prints": [
    "Vellum Prints",
    "Printed on calf vellum, these works emphasize surface, materiality, and memory. The image becomes less a reproduction than a physical botanical trace.",
  ],
  "/publications": [
    "PUBLICATIONS",
    "Artist publications, editorial texts, curatorial writing, and institutional research.",
  ],
  "/rooms": [
    "Exhibition Rooms",
    "From orchard to fruit, from fruit to portrait, from portrait to archive, and from archive to object.",
  ],
  "/space": [
    "INSTALLATION",
    "Installation studies will be developed later. For now, the site focuses on the primary works of Masumi Shiohara.",
  ],
};
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Home from "../../page";
import Index from "../../projects/botanical-portraits/page";
import Series from "../../works/[slug]/page";
import { workSeries } from "../../work-series-data";
import { siteConfig } from "../../site-config";
import { localize, phrase } from "../../i18n/public/render";
import { alternatives, gallery, locales, pages } from "../../i18n/locales";

type Params = { lang: string; path?: string[] };
type Props = { params: Promise<Params> };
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
function resolve(params: Params) {
  const route = "/" + (params.path ?? []).join("/");
  if (!additional.includes(params.lang) || !pages.includes(route)) notFound();
  return {
    lang: params.lang,
    route,
    series: workSeries.find((s) => route === "/works/" + s.slug),
  };
}
export async function generateMetadata(props: Props): Promise<Metadata> {
  const { lang, route, series } = resolve(await props.params);
  const languages = alternatives(route, siteConfig.siteUrl);
  const title =
    phrase(
      titles[route]?.[0] ??
        series?.title ??
        (route === gallery
          ? "Works"
          : "Botanical forms held in silence, precision, and light."),
      lang,
    ) + " | Masumi Shiohara";
  const description = phrase(
    titles[route]?.[1] ??
      series?.statement ??
      "Twelve bodies of work formed through cultivation, breeding, orchard time, photography, object making, and fruit as artistic material.",
    lang,
  );
  const image =
    series?.heroImage ?? workSeries.find((s) => s.code === "MS-BG")!.heroImage;
  return {
    title,
    description,
    robots:
      route === "/private-preview"
        ? { index: false, follow: false }
        : undefined,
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
export default async function LocalizedPage(props: Props) {
  const { lang, route, series } = resolve(await props.params);
  if (views[route]) return localize(views[route](), lang);
  if (route.startsWith("/projects/") && route !== gallery) {
    const dictionary = Object.fromEntries(
      Object.keys(botany).map((k) => [k, phrase(k, lang)]),
    );
    return (
      <ProjectView
        params={{ slug: route.split("/")[2] }}
        dictionary={dictionary}
        language={lang}
      />
    );
  }
  const view = series
    ? await Series({ params: Promise.resolve({ slug: series.slug }) })
    : route === gallery
      ? Index()
      : Home();
  return localize(view, lang);
}
