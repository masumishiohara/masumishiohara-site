import { notFound } from "next/navigation";
import { alternatives } from "../../i18n/locales";
import { projects } from "../../project-data";
import { siteConfig } from "../../site-config";
import ProjectView from "./ProjectView";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  if (!projects.some((project) => project.slug === slug)) notFound();
  const path = "/projects/" + slug;
  return {
    alternates: {
      canonical: siteConfig.siteUrl + path,
      languages: alternatives(path, siteConfig.siteUrl),
    },
  };
}

export default async function ProjectPage({ params }: Props) {
  return <ProjectView params={await params} />;
}
