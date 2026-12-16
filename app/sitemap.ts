import type { MetadataRoute } from "next";
import { siteConfig } from "./site-config";
import { alternatives } from "./i18n/locales";
import routes from "./i18n/routes.json";

export default function sitemap(): MetadataRoute.Sitemap {
  return routes.filter(route => route !== "/private-preview").flatMap(route => {
    const languages = alternatives(route, siteConfig.siteUrl);
    return Object.values(languages).map(url => ({
      url, alternates: { languages },
    }));
  });
}
