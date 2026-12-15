"use client";

import { usePathname } from "next/navigation";

export default function GlobalHeader() {
  const pathname = usePathname();
  const isJapanese = pathname === "/ja" || pathname.startsWith("/ja/");

  // The public portfolio has matching paths. Archived and CMS views do not.
  const isWorksArchive = pathname === "/ja/original/works" ||
    pathname === "/ja/works" || pathname === "/ja/sanity-works";
  const englishPath = isWorksArchive ? "/projects/botanical-portraits"
    : pathname === "/ja/original" || pathname.startsWith("/ja/kanri-demo") ? "/"
    : pathname.slice(3) || "/";
  const japanesePath = pathname === "/" || pathname === "/sanity-test" ||
    pathname.startsWith("/studio") ? "/ja" : `/ja${pathname}`;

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
            <a href={englishPath} hrefLang="en" className="languageSwitch">
              English
            </a>
          </>
        ) : (
          <>
            <a href="/projects/botanical-portraits">Works</a>
            <a href="/about">About</a>
            <a href="/exhibitions">Exhibitions</a>
            <a href="/contact">Contact</a>
            <a href={japanesePath} hrefLang="ja" className="languageSwitch">
              日本語サイト
            </a>
          </>
        )}
      </nav>
    </header>
  );
}