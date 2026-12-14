import { execFileSync } from "node:child_process";
import { requireEditor } from "../../../../../lib/require-editor";
import { localOwnerModeConfigured } from "../../../../../lib/owner-local-policy";
import Gallery from "./Gallery";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function BatchEditor() {
  await requireEditor();
  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  return <Gallery commit={commit} localMode={localOwnerModeConfigured()} />;
}
