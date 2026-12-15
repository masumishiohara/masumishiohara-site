import { createHash } from "node:crypto";
import { startLocalSession } from "../../../../lib/owner-local-session";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  LOCAL_OWNER_COOKIE, LOCAL_OWNER_MAX_AGE,
  localOwnerCookieValue, localOwnerHost, localOwnerModeConfigured,
  safeLocalOwnerMatch,
} from "../../../../lib/owner-local-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-Robots-Tag": "noindex, nofollow",
};
const deny = (status = 404) => new Response(null, { status, headers });

/**
 * This is NOT a remote login endpoint. It is accessible only on
 * http://127.0.0.1:<ownerPort> when a launch script has:
 *  1) checked the exact numeric GitHub owner ID with gh OAuth,
 *  2) started Next bound exclusively to loopback,
 *  3) generated a new cryptographic 256-bit one-run bootstrap key, and
 *  4) opened a one-time same-site 127.0.0.1 bootstrap HTML form.
 *
 * Never create a GET login URL (a query parameter would leak to history/logs).
 */
export async function GET() {
  return deny();
}
export async function POST(request: NextRequest) {
  if (!localOwnerModeConfigured() ||
    request.headers.get("host") !== localOwnerHost() ||
    request.headers.get("origin") !== process.env.CMS_LOCAL_BOOT_ORIGIN ||
    !request.headers.get("content-type")?.startsWith(
      "application/x-www-form-urlencoded")) return deny();

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > 512) return deny(413);
  let submitted: string;
  try {
    const body = await request.text();
    if (body.length > 512) return deny(413);
    const form = new URLSearchParams(body);
    submitted = form.get("ownerGrant") ?? "";
  } catch {
    return deny(400);
  }
  const expected = process.env.CMS_LOCAL_GRANT_HASH;
  if (!expected || !/^[a-f0-9]{64}$/.test(expected) ||
      !safeLocalOwnerMatch(createHash("sha256").update(submitted).digest("hex"), expected))
    return deny(403);

  if (!startLocalSession()) return deny(403);
  const destination = new URL("/ja/kanri-demo/visual/batch",
    "http://" + localOwnerHost());
  const response = NextResponse.redirect(destination, {
    status: 303, headers,
  });
  response.cookies.set(LOCAL_OWNER_COOKIE,
    localOwnerCookieValue(process.env.CMS_LOCAL_OWNER_SECRET!), {
      path: "/", httpOnly: true, sameSite: "strict",
      secure: false, maxAge: LOCAL_OWNER_MAX_AGE,
    });
  return response;
}
