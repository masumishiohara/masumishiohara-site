import type { MetadataRoute } from "next";
import { siteConfig } from "./site-config";
import { japanesePath } from "./i18n/paths";
import routes from "./i18n/routes.json";

export default function sitemap(): MetadataRoute.Sitemap {
  return routes.filter(route => route !== "/private-preview").flatMap(route => {
    const languages = {
      en: siteConfig.siteUrl + route,
      ja: siteConfig.siteUrl + japanesePath(route),
    };
    return Object.values(languages).map(url => ({
      url, alternates: { languages },
    }));
  });
}
