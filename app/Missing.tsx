"use client";
import GlobalHeader from "./GlobalHeader";
import styles from "./not-found.module.css";
import { localized, localeOf } from "./i18n/locales";
import { preference } from "./i18n/preference";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
export default function Missing({
  messages,
}: {
  messages: Record<string, string[]>;
}) {
  const path = usePathname();
  const [lang, set] = useState("");
  useEffect(() => {
    let selected = localeOf(path);
    try {
      const saved =
        document.cookie
          .split("; ")
          .find((v) => v.startsWith(preference + "="))
          ?.split("=")[1] || localStorage.getItem(preference);
      if (saved && Object.hasOwn(messages, saved)) selected = saved;
    } catch {}
    set(selected);
    document.documentElement.lang = selected;
    document.documentElement.dir = selected === "ar" ? "rtl" : "ltr";
    document.title = "404 | " + messages[selected][0];
  }, [path, messages]);
  if (!lang)
    return (
      <main className={styles.notFoundPage}>
        <p>404</p>
        <noscript>
          <a href="/">Masumi Shiohara</a>
        </noscript>
      </main>
    );
  return (
    <>
      <GlobalHeader missingLanguage={lang} />
      <main className={styles.notFoundPage} lang={lang}>
        <section className={styles.panel}>
          <p className={styles.eyebrow}>404</p>
          <h1>{messages[lang][0]}</h1>
          <a className={styles.primaryCta} href={localized("/", lang)}>
            {messages[lang][1]}
          </a>
        </section>
      </main>
    </>
  );
}
