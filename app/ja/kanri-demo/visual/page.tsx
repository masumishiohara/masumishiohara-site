import { execFileSync } from "node:child_process";
import { requireEditor } from "../../../../lib/require-editor";
import Room from "./Room";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Editor() {
  await requireEditor();
  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  return <Room commit={commit} />;
}
