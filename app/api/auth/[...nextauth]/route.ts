import NextAuth from "next-auth";
import { ownerAuthOptions, isOwnerAuthConfigured } from "../../../../lib/owner-auth";

// When credentials are not configured, do not activate any authentication endpoint.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handler = isOwnerAuthConfigured()
  ? NextAuth(ownerAuthOptions)
  : async () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

export { handler as GET, handler as POST };
