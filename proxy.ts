import { NextRequest, NextResponse } from "next/server";
import {
  pages,
  locales,
  localeOf,
  basePath,
  localized,
} from "./app/i18n/locales";
import { preference } from "./app/i18n/preference";
export function proxy(request: NextRequest) {
  const url = request.nextUrl.clone(),
    path = url.pathname.replace(/\/+$/, "") || "/";
  const base = basePath(path);
  if (!pages.includes(base)) return NextResponse.next();
  const lang = localeOf(path),
    saved = request.cookies.get(preference)?.value;
  const select =
    url.searchParams.get("_choose") === lang &&
    request.headers.get("sec-fetch-site") === "same-origin";
  if (select || (saved && locales.includes(saved) && saved !== lang)) {
    if (select) url.searchParams.delete("_choose");
    else if (saved) url.pathname = localized(base, saved);
    const response = NextResponse.redirect(url, 307);
    if (select)
      response.cookies.set(preference, lang, {
        path: "/",
        sameSite: "lax",
        maxAge: 34560000,
        secure: url.protocol === "https:",
      });
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Vary", "Cookie");
    return response;
  }
  const response = NextResponse.next();
  response.headers.set("Vary", "Cookie");
  return response;
}
export const config = {
  matcher: ["/((?!api/|_next/|studio/|ja/kanri-demo|.*\\..*).*)"],
};
