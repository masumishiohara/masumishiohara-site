"use client";

import { Analytics } from "@vercel/analytics/next";
import { usePathname } from "next/navigation";

export default function SiteAnalytics() {
  const pathname = usePathname();
  if (/^\/(studio|ja\/kanri-demo)(\/|$)/.test(pathname)) return null;

  // 画像管理室などの埋め込みプレビューは閲覧数に含めない。
  return <Analytics beforeSend={(event) => (window.self === window.top ? event : null)} />;
}
