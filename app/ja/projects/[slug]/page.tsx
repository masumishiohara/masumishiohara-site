import { notFound } from "next/navigation";
import { getProject } from "../../../project-data";
import ProjectView from "../../../projects/[slug]/ProjectView";
import { japaneseProjectCopy } from "../project-copy";

export default function JapaneseProjectPage({ params }: { params: { slug: string } }) {
  if (!getProject(params.slug)) notFound();
  return <ProjectView params={params} translation={japaneseProjectCopy} />;
}
