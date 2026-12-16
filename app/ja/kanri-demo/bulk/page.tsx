import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { isCorrectAuthHost, isOwnerAuthConfigured, mayRunLocalEditor } from "../../../../lib/owner-auth-policy";
import { isOwnerSession, ownerAuthOptions } from "../../../../lib/owner-auth";
import BatchManager from "./BatchManager";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function OwnerBulkEditor() {
  if (!mayRunLocalEditor()) {
    if (!isOwnerAuthConfigured() || !isCorrectAuthHost(headers().get("host"))) notFound();
    let session;
    try { session = await getServerSession(ownerAuthOptions); }
    catch { notFound(); }
    if (!isOwnerSession(session)) {
      redirect("/api/auth/signin?callbackUrl=%2Fja%2Fkanri-demo%2Fbulk");
    }
  }
  return <BatchManager />;
}
