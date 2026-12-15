import SeriesPage from "../../../works/SeriesPage";

export const metadata = { title: "キャンバスシート作品｜塩原真澄" };
export const dynamic = "force-dynamic";

export default async function CanvasStudies() {
  return SeriesPage({ slug: "canvas-botanical-studies", ja: true });
}
