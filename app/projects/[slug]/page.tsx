import { notFound } from "next/navigation";
import { getProject } from "../../project-data";
import ProjectView from "./ProjectView";

export default function ProjectPage({ params }: { params: { slug: string } }) {
  if (!getProject(params.slug)) notFound();
  return <ProjectView params={params} />;
}
