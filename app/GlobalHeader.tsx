"use client";

import { chooseLanguage } from "./i18n/preference";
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

export default function GlobalHeader({
  missingLanguage = "",
}: {
  missingLanguage?: string;
}) {
  const pathname = usePathname();

  if (!missingLanguage && !pages.includes(basePath(pathname))) return null;
  const errorLanguage = missingLanguage;
  const lang = errorLanguage || localeOf(pathname);
  const isJapanese = lang === "ja";
  const path = basePath(pathname);
  const multilingual = pages.includes(path) || !!errorLanguage;
  const labels = (nav as Record<string, string[]>)[lang];
  const languageHref = errorLanguage
    ? isJapanese
      ? "/"
      : "/ja"
    : counterpart(pathname);
  function keepPosition(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!routes.includes(isJapanese ? languageHref : pathname)) return;
    chooseLanguage(isJapanese ? "en" : "ja");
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
              <a href={localized(url, lang)} key={url}>
                {labels[i + 1]}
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
            <LanguagePicker
              lang={lang}
              hrefs={alternatives(errorLanguage ? "/" : path)}
            />
          </span>
        )}
      </nav>
    </header>
  );
}
