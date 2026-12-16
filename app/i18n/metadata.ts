import { alternatives } from "./locales";
import type { Metadata } from "next";
import { siteConfig } from "../site-config";
import { japanesePath } from "./paths";

export function pageMetadata(route: string, label: string, image = "/botanical.jpg"): Metadata {
  const en = siteConfig.siteUrl + route;
  const ja = siteConfig.siteUrl + japanesePath(route);
  const title = label + " | 塩原真澄";
  const description = "写真家・塩原真澄の「" + label + "」。果樹栽培と育種、植物の造形、写真とオブジェをめぐる制作をご紹介します。";
  return {
    title, description,
    alternates: { canonical: ja, languages: alternatives(route, siteConfig.siteUrl) },
    openGraph: { title, description, url: ja, locale: "ja_JP", images: [siteConfig.siteUrl + image] },
  };
}
