"use client";

import { usePathname } from "next/navigation";

export default function GlobalHeader() {
  const pathname = usePathname();
  const isJapanese = pathname === "/ja" || pathname.startsWith("/ja/");

  const collection = "/works/canvas-botanical-studies";
  const isCollection = pathname === collection || pathname === "/ja" + collection;
  let languageHref = pathname === collection ? "/ja" + collection : "/ja";

  function keepWork(event: React.MouseEvent<HTMLAnchorElement>) {
    if (!isCollection) return;
    const work = Array.from(document.querySelectorAll(".workCard")).find(card => {
      const rect = card.getBoundingClientRect();
      return rect.top < innerHeight / 2 && rect.bottom > innerHeight / 2;
    });
    const hash = location.hash;
    const target = /^#work-ms-cs-\d{3}$/.test(hash) ? document.getElementById(hash.slice(1)) : null;
    const rect = target?.getBoundingClientRect();
    event.currentTarget.hash = rect && rect.top < innerHeight && rect.bottom > 0 ? hash : work?.id || "";
  }

  if (isJapanese) {
    if (pathname === "/ja/works") {
      languageHref = "/projects/botanical-portraits";
    } else {
      languageHref = pathname.replace(/^\/ja/, "") || "/";
    }
  }

  return (
    <header className={isCollection ? "museuGlobalHeader collectionHeader" : "museuGlobalHeader"} lang={isJapanese ? "ja" : "en"}>
      <a
        href={isJapanese ? "/ja" : "/"}
        className="museuGlobalLogo"
      >
        MASUMI SHIOHARA
      </a>

      <nav className="museuGlobalNav">
        {isJapanese ? (
          <>
            <a href="/ja/works">作品</a>
            <a href="/ja/about">プロフィール</a>
            <a href="/ja/exhibitions">展示・掲載</a>
            <a href="/ja/contact">お問い合わせ</a>
            <a href={languageHref} className="languageSwitch" onClick={keepWork}>
              English
            </a>
          </>
        ) : (
          <>
            <a href="/projects/botanical-portraits">Works</a>
            <a href="/about">About</a>
            <a href="/exhibitions">Exhibitions</a>
            <a href="/contact">Contact</a>
            <a href={languageHref} className="languageSwitch" onClick={keepWork}>
              日本語サイト
            </a>
          </>
        )}
      </nav>
    </header>
  );
}