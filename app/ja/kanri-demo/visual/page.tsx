import { execFileSync } from "node:child_process";
import { notFound } from "next/navigation";
import Room from "./Room";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function Editor() {
  // SECURITY HOLD: production and all internet-accessible Preview deployments
  // are closed until server-verified owner authentication is implemented and
  // independently tested from a signed-out browser. A hidden URL is not auth.
  // Local developer mode is the only permitted environment for now.
  if (process.env.NODE_ENV !== "development" || process.env.VERCEL_ENV || process.env.VERCEL)
    notFound();
  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  return <Room commit={commit} />;
}
