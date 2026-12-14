import { endLocalSession } from "../../../../lib/owner-local-session";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { requireEditor } from "../../../../lib/require-editor";
import {
  LOCAL_OWNER_COOKIE, localOwnerHost, localOwnerModeConfigured,
} from "../../../../lib/owner-local-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  return new Response(null, { status: 404,
    headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: NextRequest) {
  if (!localOwnerModeConfigured() ||
    request.headers.get("host") !== localOwnerHost() ||
    request.headers.get("origin") !== "http://" + localOwnerHost())
    return new Response(null, { status: 404 });
  await requireEditor();
  endLocalSession();
  const response = NextResponse.json({ signedOut: true },
    { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(LOCAL_OWNER_COOKIE, "", {
    path: "/", httpOnly: true, sameSite: "strict",
    maxAge: 0, secure: false,
  });
  return response;
}
