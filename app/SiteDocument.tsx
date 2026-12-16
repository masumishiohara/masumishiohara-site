"use client";

import { reconcile } from "./i18n/preference";
import { usePathname } from "next/navigation";
import { localeOf, basePath, pages } from "./i18n/locales";
import type { ReactNode } from "react";

// Render the language in the initial HTML, and update it on client navigation.
export default function SiteDocument({ children }: { children: ReactNode }) {
  const path = usePathname();
  const lang = pages.includes(basePath(path)) ? localeOf(path) : "en";
  return (
    <html
      lang={lang}
      dir={lang === "ar" ? "rtl" : undefined}
      translate="no"
      className="notranslate"
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: reconcile }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
