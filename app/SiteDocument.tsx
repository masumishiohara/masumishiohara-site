"use client";

import { usePathname } from "next/navigation";
import { localeOf } from "./i18n/locales";
import type { ReactNode } from "react";

// Render the language in the initial HTML, and update it on client navigation.
export default function SiteDocument({ children }: { children: ReactNode }) {
  const path = usePathname();
  const lang = localeOf(path);
  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : undefined} translate="no" className="notranslate">
      <body>{children}</body>
    </html>
  );
}
