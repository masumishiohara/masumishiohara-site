"use client";

import {locales,localized} from "../../../../i18n/locales";
import { useEffect, useRef, useState } from "react";
import { workSeries } from "../../../../work-series-data";
import { type Draft, translateLabel } from "./model";
import styles from "./Preview.module.css";

type Props = { draft: Draft; lang: string; width: number };
const allowed = new Set(
  "header nav main section article footer a div h1 h2 h3 h4 p span small strong em br img style".split(
    " ",
  ),
);

function asset(value: string, pattern: RegExp) {
  const url = new URL(value, location.origin);
  if (
    url.origin !== location.origin ||
    url.username ||
    url.password ||
    !pattern.test(url.pathname)
  )
    throw Error();
  return url.href;
}

// Parse inside an inert template. No page scripts, live links or form controls
// enter the frame. User-entered copy is applied later via textContent only.
function snapshot(source: string, lang: string, id: string) {
  if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(lang)) throw Error();
  const dir = /^(ar|he|fa|ur|ps|sd|yi|dv|ku-Arab)(-|$)/i.test(lang)
    ? "rtl"
    : "ltr";
  const template = document.createElement("template");
  template.innerHTML = source;
  const root = template.content;
  root
    .querySelectorAll("script,noscript,iframe,object,embed,template,[data-picker],[data-note],.workJump")
    .forEach((el) => el.remove());
  const css = Array.from(
    root.querySelectorAll('link[rel="stylesheet"]'),
    (node) => {
      const sheet = document.createElement("link");
      sheet.rel = "stylesheet";
      sheet.href = asset(
        node.getAttribute("href") || "",
        /^\/_next\/static\/.+\.css$/,
      );
      if (process.env.NODE_ENV === "development")
        sheet.href = sheet.href.replace(/\?v=\d+$/, "");
      return sheet.outerHTML;
    },
  ).join("");
  if (!css || root.querySelectorAll("main").length !== 1) throw Error();

  const label = (text: string) => {
    const key = text.trim();
    if (!key || locales.includes(lang) || /^(MS-[A-Z]{2}(-\d{3})?|[0-9]+)$/.test(key))
      return text;
    const translated = translateLabel(key, lang);
    return translated ? text.replace(key, () => translated) : "";
  };
  const blocks = Array.from(root.querySelectorAll("header,main,footer")).filter(
    (el) => !el.parentElement?.closest("header,main,footer"),
  );
  for (const block of blocks) {
    for (const node of [block, ...Array.from(block.querySelectorAll("*"))]) {
      if (
        !allowed.has(node.localName) ||
        node.namespaceURI !== "http://www.w3.org/1999/xhtml"
      )
        throw Error();
      for (const { name, value } of Array.from(node.attributes)) {
        if (name === "src" && node.localName === "img") {
          node.setAttribute(
            "src",
            asset(value, /^\/gallery\/[a-z0-9-]+\/[a-z0-9._-]+$/i),
          );
        } else if (name === "alt" || name === "aria-label") {
          node.setAttribute(name, label(value));
        } else if (!["id", "class", "aria-labelledby"].includes(name))
          node.removeAttribute(name);
      }
      if (node.localName === "style") {
        const raw = (node.textContent || "").replace(/&quot;/g, '"');
        if (/@import|url\s*\(|<\/style/i.test(raw)) throw Error();
        node.textContent = raw;
      } else {
        for (const child of Array.from(node.childNodes)) {
          if (child.nodeType === Node.TEXT_NODE)
            child.textContent = label(child.textContent || "");
        }
      }
    }
  }

  // The disabled language button identifies the snapshot rather than linking away.
  const button = root.querySelector(".languageSwitch");
  if (button && !["en","ja"].includes(lang))
    button.textContent =
      new Intl.DisplayNames([lang], { type: "language" }).of(lang) || lang;
  const home = id === "home";
  const target = home
    ? root.querySelector('main section[aria-labelledby="home-title"]')
    : root.getElementById("work-" + id.toLowerCase());
  const title = target?.querySelector(home ? "#home-title" : "h2");
  const copy = home
    ? title?.nextElementSibling
    : target?.querySelector(".featuredText span,.workCard div span");
  const image = target?.querySelector("img");
  if (!target || !title || !copy || !image?.getAttribute("src")) throw Error();
  target.setAttribute("data-preview", "target");
  title.setAttribute("data-preview", "title");
  copy.setAttribute("data-preview", "body");
  const latin = document.createElement("bdi");
  latin.dir = "ltr";
  latin.lang = "la";
  latin.dataset.preview = "latin";
  title.after(latin);
  if (!home) {
    for (const key of ["fruit", "cultivar", "caption"]) {
      const line = document.createElement("bdi");
      line.dataset.book = key;
      if (key === "caption") copy.after(line);
      else latin.before(line);
    }
  }
  image.setAttribute("data-preview", "photo");
  if (!home) {
    const thumb = Array.from(root.querySelectorAll(".thumb img")).find(
      (el) => el.getAttribute("src") === image.getAttribute("src"),
    );
    if (!thumb) throw Error();
    thumb.setAttribute("data-preview", "photo");
  }
  const origin = location.origin;
  const policy = `default-src 'none'; style-src 'unsafe-inline' ${origin}; img-src ${origin} blob:; font-src ${origin}; base-uri 'none'; form-action 'none'`;
  return `<!doctype html><html lang="${lang}" dir="${dir}" translate="no"><head>
    <meta http-equiv="Content-Security-Policy" content="${policy}">
    <meta name="referrer" content="no-referrer">${css}
    <style>html{scroll-behavior:auto!important;scrollbar-width:none}::-webkit-scrollbar{display:none}
    .workCard,.featuredText{min-width:0}
    [data-preview=title],[data-preview=latin],[data-preview=body],[data-book]{overflow-wrap:anywhere}
    [data-book]{display:block;white-space:pre-wrap;margin-block:10px;line-height:1.65;font-size:14px}
    [data-book]:empty{display:none}
    [data-preview=latin]{display:block;white-space:pre-wrap;text-transform:none;margin-block:12px;font-size:14px;line-height:1.5}
    [data-preview=latin]:empty{display:none} [data-preview=body]{white-space:pre-line}</style>
    </head><body>${blocks.map((el) => el.outerHTML).join("")}</body></html>`;
}

function Frame({ draft, lang, width }: Props) {
  const [html, setHtml] = useState("");
  const [doc, setDoc] = useState<Document>();
  const [error, setError] = useState("");
  const [available, setAvailable] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const { id, photo, latin } = draft;
  const copy = draft.copy[lang];
  const height = width <= 700 ? 844 : 900;
  const scale = Math.min(1, available / width);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setAvailable(entry.contentRect.width),
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    async function load() {
      const series = workSeries.find((s) =>
        s.works.some((work) => work.id === id),
      );
      if (id !== "home" && !series) throw Error();
      const response = await fetch(localized(series?"/works/"+series.slug:"/",locales.includes(lang)?lang:"en"), {
        signal: ctrl.signal,
        mode: "same-origin",
        redirect: "error",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok) throw Error();
      const page = snapshot(await response.text(), lang, id);
      if (!ctrl.signal.aborted) setHtml(page);
    }
    load().catch(() => {
      if (!ctrl.signal.aborted)
        setError("掲載ページまたは対象作品を確認できませんでした。");
    });
    return () => ctrl.abort();
  }, [id, lang]);

  useEffect(() => {
    if (!doc) return;
    doc.querySelector('[data-preview="title"]')!.textContent =
      copy?.title ?? "";
    doc.querySelector('[data-preview="body"]')!.textContent = copy?.body ?? "";
    const scientific = doc.querySelector('[data-preview="latin"]')!;
    scientific.replaceChildren();
    latin.split(/<i>([^<>]+)<\/i>/g).forEach((part,i) => {
      const el = i % 2 ? doc.createElement("i") : doc.createTextNode("");
      el.textContent = part;
      scientific.append(el);
    });
    if (!latin) scientific.replaceChildren();
    for (const key of ["fruit","cultivar","caption"] as const) {
      const el=doc.querySelector('[data-book="'+key+'"]');
      if (el) el.textContent=copy?.[key] ?? "";
    }
    doc
      .querySelectorAll<HTMLImageElement>('[data-preview="photo"]')
      .forEach((img) => {
        img.alt = copy?.alt ?? "";
      });
  }, [doc, copy, latin]);

  useEffect(() => {
    if (!doc) return;
    const photos = Array.from(
      doc.querySelectorAll<HTMLImageElement>('[data-preview="photo"]'),
    );
    const url = photo ? URL.createObjectURL(photo) : null;
    const original = photos[0].src;
    let active = true;
    setError("");
    if (url)
      photos.forEach((img) => {
        img.src = url;
      });
    Promise.all([doc.fonts.ready, ...photos.map((img) => img.decode())])
      .then(() => {
        if (!active) return;
        if (Array.from(doc.images).some((img) => !img.naturalWidth))
          throw Error();
        const target = doc.querySelector('[data-preview="target"]')!;
        const rect = target.getBoundingClientRect();
        const view = doc.defaultView!;
        view.scrollTo(
          0,
          id === "home"
            ? 0
            : view.scrollY +
                rect.top -
                Math.max(90, (height - rect.height) / 2),
        );
      })
      .catch(() => {
        if (active) setError("画像を表示できません。写真を確認してください。");
      });
    return () => {
      active = false;
      if (url) {
        photos.forEach((img) => {
          img.src = original;
        });
        URL.revokeObjectURL(url);
      }
    };
  }, [doc, photo, id, height, width]);

  return (
    <div className={styles.box} ref={box}>
      {error && <p role="alert">{error}</p>}
      {!html && !error && <p role="status">掲載画面を読み込んでいます…</p>}
      {html && (
        <div
          className={styles.viewport}
          style={{ width: width * scale, height: height * scale }}
        >
          <iframe
            title={`掲載プレビュー ${id} · ${lang}`}
            sandbox="allow-same-origin"
            referrerPolicy="no-referrer"
            srcDoc={html}
            width={width}
            height={height}
            style={{
              width,
              height,
              transform: `scale(${scale})`,
              visibility: doc && !error ? "visible" : "hidden",
            }}
            onLoad={(event) => {
              const loaded = event.currentTarget.contentDocument;
              if (
                !loaded ||
                !loaded.querySelector("[data-preview=target]") ||
                Array.from(
                  loaded.querySelectorAll<HTMLLinkElement>(
                    'link[rel="stylesheet"]',
                  ),
                ).some((link) => !link.sheet)
              ) {
                setError("プレビューのレイアウトを読み込めませんでした。");
                return;
              }
              setDoc(loaded);
            }}
          />
        </div>
      )}
    </div>
  );
}

export default function Preview(props: Props) {
  return <Frame key={props.draft.id + "/" + props.lang} {...props} />;
}
