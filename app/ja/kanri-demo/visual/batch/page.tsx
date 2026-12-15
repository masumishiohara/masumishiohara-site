import { execFileSync } from "node:child_process";
import { requireEditor } from "../../../../../lib/require-editor";
import Gallery from "./Gallery";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function BatchEditor() {
  const session = await requireEditor();
  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    (session.oauth ? "" : execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim());
  return <Gallery commit={commit} {...session} />;
}
