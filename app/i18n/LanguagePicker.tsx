"use client";

import {chooseLanguage} from "./preference";
import { flushSync } from "react-dom";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./LanguagePicker.module.css";

// Native name, panel title and close action, in display order.
const labels: Record<string, [string, string, string]> = {
  en: ["English", "Choose a language", "Close"],
  ja: ["日本語", "言語を選択", "閉じる"],
  de: ["Deutsch", "Sprache wählen", "Schließen"],
  fr: ["Français", "Choisir une langue", "Fermer"],
  es: ["Español", "Elegir idioma", "Cerrar"],
  "zh-Hans": ["简体中文", "选择语言", "关闭"],
  "zh-Hant": ["繁體中文", "選擇語言", "關閉"],
  ko: ["한국어", "언어 선택", "닫기"],
  nl: ["Nederlands", "Kies een taal", "Sluiten"],
  it: ["Italiano", "Scegli una lingua", "Chiudi"],
  pt: ["Português", "Escolher idioma", "Fechar"],
  ar: ["العربية", "اختر اللغة", "إغلاق"],
  hi: ["हिन्दी", "भाषा चुनें", "बंद करें"],
  id: ["Bahasa Indonesia", "Pilih bahasa", "Tutup"],
  ru: ["Русский", "Выберите язык", "Закрыть"],
};

type Props = { lang: string; hrefs: Record<string, string> };

export default function LanguagePicker({ lang, hrefs }: Props) {
  const [name, title, close] = labels[lang] ?? labels.en;
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const current = useRef<HTMLAnchorElement>(null);
  const id = useId();
  const [suffix, setSuffix] = useState<string | null>(null);

  // Static management snapshots do not execute scripts or allow interactive widgets.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready)
    return (
      <>
        <noscript>
          <details className={styles.fallback}>
            <summary>{name} ▾</summary>
            <div>
              {Object.entries(hrefs).map(([code, path]) => (
                <a key={code} hrefLang={code} lang={code} href={path+"?_choose="+code}>
                  {labels[code][0]}{" "}
                </a>
              ))}
            </div>
          </details>
        </noscript>
      </>
    );
  function open() {
    const visible=Array.from(document.querySelectorAll<HTMLElement>("main [id^=work-]")).map(e=>({id:e.id,rect:e.getBoundingClientRect()})).filter(({rect})=>rect.top<innerHeight && rect.bottom>0);
    if(visible.length&&!visible.some(v=>"#"+v.id===location.hash)&&visible[0].rect.top<innerHeight/2){
      history.replaceState(history.state,"","#"+visible[0].id);
    }
    // Set the actual href too, so opening a link in a new tab keeps the work.
    flushSync(() => setSuffix(window.location.search + window.location.hash));
    dialog.current?.showModal();
    current.current?.focus();
  }

  return (
    <>
      <button
        type="button"
        ref={trigger}
        lang={lang}
        dir="auto"
        className={styles.trigger}
        aria-haspopup="dialog"
        aria-controls={id}
        aria-label={title + " · " + name}
        onClick={open}
      >
        <svg
          viewBox="0 0 24 24"
          width="17"
          height="17"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
        >
          <circle cx="12" cy="12" r="9.5" />
          <ellipse cx="12" cy="12" rx="4.3" ry="9.5" />
          <path d="M2.5 12h19M4.6 6.3q7.4 3 14.8 0M4.6 17.7q7.4-3 14.8 0" />
        </svg>
        <span>{name}</span>
      </button>
      <dialog
        ref={dialog}
        id={id}
        lang={lang}
        dir={lang === "ar" ? "rtl" : "ltr"}
        className={styles.dialog}
        aria-labelledby={id + "-title"}
        onClose={() => {
          setSuffix(null);
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className={styles.panel}>
          <div className={styles.heading}>
            <h2 id={id + "-title"}>{title}</h2>
            <button
              type="button"
              className={styles.close}
              aria-label={close}
              onClick={() => dialog.current?.close()}
            >
              <svg
                viewBox="0 0 20 20"
                width="20"
                height="20"
                aria-hidden="true"
                stroke="currentColor"
                strokeWidth="1.3"
              >
                <path d="M4 4l12 12M16 4L4 16" />
              </svg>
            </button>
          </div>
          <div className={styles.grid}>
            {suffix !== null &&
              Object.entries(labels).map(([code, [native]]) => {
                const active = code === lang;
                const path = hrefs[code];
                if (!path) return null;
                return (
                  <a
                    key={code}
                    onAuxClick={event=>{if(event.button===1)chooseLanguage(code)}} href={path + suffix}
                    hrefLang={code}
                    lang={code}
                    dir={code === "ar" ? "rtl" : "ltr"}
                    ref={active ? current : undefined}
                    aria-current={active ? "page" : undefined}
                    onClick={(event) => {
                      chooseLanguage(code);
                      event.currentTarget.href =
                        path + location.search + location.hash;
                      if (
                        !event.metaKey &&
                        !event.ctrlKey &&
                        !event.shiftKey &&
                        !event.altKey
                      )
                        dialog.current?.close();
                    }}
                  >
                    {native}
                    {active && (
                      <svg
                        viewBox="0 0 16 16"
                        width="15"
                        height="15"
                        aria-hidden="true"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                      >
                        <path d="M2 8l4 4 8-8" />
                      </svg>
                    )}
                  </a>
                );
              })}
          </div>
        </div>
      </dialog>
    </>
  );
}
