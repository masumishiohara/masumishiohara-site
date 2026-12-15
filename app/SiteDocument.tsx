"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// Render the language in the initial HTML, and update it on client navigation.
export default function SiteDocument({ children }: { children: ReactNode }) {
  const path = usePathname();
  const japanese = path === "/ja" || path.startsWith("/ja/");
  return (
    <html lang={japanese ? "ja" : "en"} translate="no" className="notranslate">
      <body>{children}</body>
    </html>
  );
}
