import ProjectView from "../../../projects/[slug]/ProjectView";
import { projects } from "../../../project-data";
import { pageMetadata } from "../../../i18n/metadata";
import catalog from "../../../i18n/botany.json";
import { notFound } from "next/navigation";

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({params}: Props) {
  const {slug} = await params;
  const project = projects.find(item => item.slug === slug);
  if (!project) notFound();
  return pageMetadata("/projects/" + slug, catalog[project.title]);
}
export default async function Page({params}: Props) {
  const {slug} = await params;
  if (!projects.some(item => item.slug === slug)) notFound();
  return <ProjectView japanese params={{slug}} />;
}
