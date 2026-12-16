"use client";

import routes from "./i18n/routes.json";
import { counterpart } from "./i18n/paths";
import { usePathname } from "next/navigation";

export default function GlobalHeader() {
  const pathname = usePathname();
  const isJapanese = pathname === "/ja" || pathname.startsWith("/ja/");

  const languageHref = counterpart(pathname);
  function keepPosition(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!routes.includes(isJapanese ? languageHref : pathname)) return;
    const target = e.currentTarget;
    target.href = languageHref + window.location.search + window.location.hash;
  }

  return (
    <header className="museuGlobalHeader">
      <a
        href={isJapanese ? "/ja" : "/"}
        className="museuGlobalLogo"
      >
        MASUMI SHIOHARA
      </a>

      <nav className="museuGlobalNav">
        {isJapanese ? (
          <>
            <a href="/ja/projects/botanical-portraits">作品</a>
            <a href="/ja/about">プロフィール</a>
            <a href="/ja/exhibitions">展示・掲載</a>
            <a href="/ja/contact">お問い合わせ</a>
            <a href={languageHref} className="languageSwitch" onClick={keepPosition}>
              English
            </a>
          </>
        ) : (
          <>
            <a href="/projects/botanical-portraits">Works</a>
            <a href="/about">About</a>
            <a href="/exhibitions">Exhibitions</a>
            <a href="/contact">Contact</a>
            <a href={languageHref} className="languageSwitch" onClick={keepPosition}>
              日本語サイト
            </a>
          </>
        )}
      </nav>
    </header>
  );
}