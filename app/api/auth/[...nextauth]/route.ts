import NextAuth from "next-auth";
import type { NextRequest } from "next/server";
import { isCorrectAuthHost, isOwnerAuthConfigured } from "../../../../lib/owner-auth-policy";
import { ownerAuthOptions } from "../../../../lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const nextAuthHandler = NextAuth(ownerAuthOptions);
const reject = () => new Response(null, {
  status: 404,
  headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" },
});

async function handler(request: NextRequest, context: { params: Promise<{ nextauth: string[] }> }) {
  // This is deliberately closed in Vercel Preview, on alternate domains,
  // and until the owner has configured the GitHub OAuth App in Vercel.
  if (!isOwnerAuthConfigured() || !isCorrectAuthHost(request.headers.get("host")))
    return reject();
  return nextAuthHandler(request, context);
}
export { handler as GET, handler as POST };
