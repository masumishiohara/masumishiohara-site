import { execFileSync } from "node:child_process";
import { notFound } from "next/navigation";
import Room from "./Room";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { ownerAuthOptions, isOwnerAuthConfigured } from "../../../../lib/owner-auth";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Editor() {
  // Fail closed: never serve management UI unless OAuth and a signing secret
  // have been configured on the server and the exact owner is authenticated.
  if (!isOwnerAuthConfigured()) notFound();
  const session = await getServerSession(ownerAuthOptions);
  if (!session || (session as typeof session & { ownerAuthenticated?: boolean }).ownerAuthenticated !== true)
    redirect("/api/auth/signin?callbackUrl=%2Fja%2Fkanri-demo%2Fvisual");
  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  return <Room commit={commit} />;
}
