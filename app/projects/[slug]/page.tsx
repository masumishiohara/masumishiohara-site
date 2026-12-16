import ProjectView from "./ProjectView";
export default function ProjectPage({ params }: { params: { slug: string } }) {
  return <ProjectView params={params} />;
}
