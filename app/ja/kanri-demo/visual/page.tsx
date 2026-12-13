import { execFileSync } from "node:child_process";
import { notFound } from "next/navigation";
import Room from "./Room";

export const metadata = { robots: { index: false, follow: false } };

export default function Editor() {
  if (
    process.env.VERCEL_ENV !== "preview" &&
    process.env.NODE_ENV !== "development"
  )
    notFound();
  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  return <Room commit={commit} />;
}
