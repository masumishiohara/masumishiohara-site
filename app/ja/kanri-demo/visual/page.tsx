import { execFileSync } from "node:child_process";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import Room from "./Room";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function Editor() {
  // The public custom domain must never serve the private editor.
  // Vercel Standard Deployment Protection gates the generated production
  // branch URL before any request reaches this Next.js page.
  // Never allow an arbitrary vercel.app hostname or user-provided URL.
  if (process.env.VERCEL_ENV === "production") {
    const host = headers().get("host")?.toLowerCase();
    if (!process.env.ADMIN_ALLOWED_HOST || host !== process.env.ADMIN_ALLOWED_HOST.toLowerCase())
      notFound();
  } else if (
    process.env.VERCEL_ENV !== "preview" &&
    process.env.NODE_ENV !== "development"
  ) {
    notFound();
  }
  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  return <Room commit={commit} />;
}
