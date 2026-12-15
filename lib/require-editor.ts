import { localExpiry } from "./owner-local-session";
import { cookies, headers } from "next/headers";
import {
  LOCAL_OWNER_COOKIE, localOwnerModeConfigured,
  localOwnerSessionAuthorized,
} from "./owner-local-policy";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import {
  isCorrectAuthHost,
  isOwnerAuthConfigured,
  mayRunLocalEditor,
} from "./owner-auth-policy";
import { isOwnerSession, ownerAuthOptions } from "./owner-auth";

export async function requireEditor() {
  const host = headers().get("host");
  if (mayRunLocalEditor()) {
    if (localOwnerModeConfigured()) {
      // A launcher-verified GitHub user, a localhost-only server, and a
      // short-lived HttpOnly cookie are ALL required for actual editing.
      const expires = localExpiry();
      if (!expires || !localOwnerSessionAuthorized(process.env, host,
        cookies().get(LOCAL_OWNER_COOKIE)?.value))
        notFound();
      return { expires, oauth: false };
    }
    if (process.env.CMS_LOCAL_OWNER_MODE ||
      process.env.CMS_LOCAL_OWNER_SECRET ||
      process.env.CMS_LOCAL_OWNER_GITHUB_ID) {
      // An incomplete or tampered local-owner configuration fails CLOSED.
      notFound();
    }
    // Preserve the isolated Playwright development test harness only on
    // loopback. Never treat a reachable LAN interface as an owner machine.
    const loopback = /^(127[.]0[.]0[.]1|localhost):([1-9][0-9]{1,4})$/.exec(host ?? "");
    if (!loopback || Number(loopback[2]) > 65535 ||
      process.env.CI !== "true" ||
      process.env.CMS_ISOLATED_QA_MODE !== "synthetic-ci")
      notFound();
    return { expires: undefined, oauth: false };
  }
  // Keep the successful PR #44 security hold. A Production owner session
  // is necessary, and Vercel Preview / alternate domains always remain 404.
  if (!isOwnerAuthConfigured() || !isCorrectAuthHost(host))
    notFound();

  let session;
  try {
    session = await getServerSession(ownerAuthOptions);
  } catch {
    notFound();
  }
  const expires = (session as { ownerExpiresAt?: number } | null)?.ownerExpiresAt;
  if (!isOwnerSession(session) || !expires || expires <= Date.now())
    redirect("/api/auth/signin?callbackUrl=%2Fja%2Fkanri-demo%2Fvisual%2Fbatch");
  return { expires, oauth: true };
}
