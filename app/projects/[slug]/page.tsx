import ProjectView from "./ProjectView";
export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  return <ProjectView params={await params} />;
}
