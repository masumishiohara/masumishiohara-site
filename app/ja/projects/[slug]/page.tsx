import ProjectView from "../../../projects/[slug]/ProjectView";
import { projects } from "../../../project-data";
import { pageMetadata } from "../../../i18n/metadata";
import catalog from "../../../i18n/botany.json";
import { notFound } from "next/navigation";

type Props = { params: { slug: string } };
export function generateMetadata({params}: Props) {
  const project = projects.find(item => item.slug === params.slug);
  if (!project) notFound();
  return pageMetadata("/projects/" + params.slug, catalog[project.title]);
}
export default function Page({params}: Props) {
  if (!projects.some(item => item.slug === params.slug)) notFound();
  return <ProjectView japanese params={params} />;
}
