import { execFileSync } from "node:child_process";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { isCorrectAuthHost, isOwnerAuthConfigured, mayRunLocalEditor } from "../../../../lib/owner-auth-policy";
import { isOwnerSession, ownerAuthOptions } from "../../../../lib/owner-auth";
import Room from "./Workspace";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Editor() {
  if (!mayRunLocalEditor()) {
    // Keep the successful PR #44 404 security hold until credentials exist.
    // Even when enabled, reject noncanonical domains and Vercel Preview.
    if (!isOwnerAuthConfigured() ||
        !isCorrectAuthHost((await headers()).get("host"))) notFound();

    // Authentication is checked on the server for every visit, including
    // compare/page.tsx which reexports this component and its dynamic flag.
    let session;
    try {
      session = await getServerSession(ownerAuthOptions);
    } catch {
      // Errors or invalid cookies must never result in access.
      notFound();
    }
    if (!isOwnerSession(session))
      redirect("/api/auth/signin?callbackUrl=%2Fja%2Fkanri-demo%2Fvisual");
  }

  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  return <Room commit={commit} />;
}
