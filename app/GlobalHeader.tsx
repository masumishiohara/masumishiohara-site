"use client";

import LanguagePicker from "./i18n/LanguagePicker";
import {
  alternatives,
  basePath,
  localeOf,
  pages,
  localized,
  gallery,
} from "./i18n/locales";
import nav from "./i18n/public/nav.json";
import routes from "./i18n/routes.json";
import { counterpart } from "./i18n/paths";
import { usePathname } from "next/navigation";

export default function GlobalHeader() {
  const pathname = usePathname();
  const isJapanese = pathname === "/ja" || pathname.startsWith("/ja/");

  const lang = localeOf(pathname);
  const path = basePath(pathname);
  const multilingual = pages.includes(path);
  const labels = (nav as Record<string, string[]>)[lang];
  const languageHref = counterpart(pathname);
  function keepPosition(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!routes.includes(isJapanese ? languageHref : pathname)) return;
    const target = e.currentTarget;
    target.href = languageHref + window.location.search + window.location.hash;
  }

  return (
    <header
      className="museuGlobalHeader"
      data-languages={multilingual || undefined}
    >
      <a dir="ltr" href={localized("/", lang)} className="museuGlobalLogo">
        MASUMI SHIOHARA
      </a>

      <nav className="museuGlobalNav">
        {labels ? (
          <>
            <a href={localized(gallery, lang)}>{labels[0]}</a>
            {["/about", "/exhibitions", "/contact"].map((url, i) => (
              <a href={url} key={url} hrefLang="en">
                {labels[i + 1]}
                <bdi className="destinationLanguage" lang="en">
                  EN
                </bdi>
              </a>
            ))}
          </>
        ) : isJapanese ? (
          <>
            <a href="/ja/projects/botanical-portraits">作品</a>
            <a href="/ja/about">プロフィール</a>
            <a href="/ja/exhibitions">展示・掲載</a>
            <a href="/ja/contact">お問い合わせ</a>
            <a
              href={languageHref}
              className="languageSwitch"
              onClick={keepPosition}
            >
              English
            </a>
          </>
        ) : (
          <>
            <a href="/projects/botanical-portraits">Works</a>
            <a href="/about">About</a>
            <a href="/exhibitions">Exhibitions</a>
            <a href="/contact">Contact</a>
            <a
              href={languageHref}
              className="languageSwitch"
              onClick={keepPosition}
            >
              日本語サイト
            </a>
          </>
        )}
        {multilingual && (
          <span data-picker="">
            <LanguagePicker lang={lang} hrefs={alternatives(path)} />
          </span>
        )}
      </nav>
    </header>
  );
}
