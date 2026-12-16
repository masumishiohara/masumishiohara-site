"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { EditorSeries, EditorWork } from "./model";
import styles from "./bulk.module.css";

type Props = {
  original?: EditorSeries;
  edited: EditorSeries;
  selected: Set<string>;
  onPick: (id: string) => void;
  imageUrls: Record<string, string>;
  compare: boolean;
  device: "desktop" | "phone";
  locale: "ja" | "en";
};

function imageFor(work: EditorWork, images: Record<string, string>) {
  return images[work.id] || work.image || "";
}

function prepareHTML(
  baseHTML: string, series: EditorSeries | undefined, images: Record<string, string>, locale: "ja" | "en",
): string {
  if (!series || !baseHTML) return "";
  const doc = new DOMParser().parseFromString(baseHTML, "text/html");
  doc.querySelectorAll("script, noscript, iframe, meta[http-equiv='refresh']").forEach((node) => node.remove());
  const base = doc.createElement("base");
  base.href = window.location.origin + "/";
  doc.head.prepend(base);
  const style = doc.createElement("style");
  style.textContent = `
    [data-bulk-id] { cursor: pointer !important; }
    [data-bulk-id].bulk-selected { outline: 4px solid #dcb46e !important; outline-offset: -3px; }
    .bulk-label { position:absolute;right:4px;top:4px;font:11px Arial,sans-serif;
      background:#c9a86a;color:#101010;padding:4px;pointer-events:none;z-index:9; }
    .seriesNav { display:none !important; }
  `;
  doc.head.append(style);
  const seriesTitle = locale === "ja" ? (series.titleJa || series.titleEn) : series.titleEn;
  const seriesStatement = locale === "ja" ? (series.statementJa || series.statementEn) : series.statementEn;
  const workTitle = (work: EditorWork) => locale === "ja" ? (work.titleJa || work.titleEn) : work.titleEn;
  const workCaption = (work: EditorWork) => locale === "ja" ? (work.captionJa || work.captionEn) : work.captionEn;
  doc.title = "下書きプレビュー | " + seriesTitle;
  const visible = series.works.filter((work) => !work.hidden);
  const setText = (selector: string, value: string) => {
    const el = doc.querySelector(selector);
    if (el) el.textContent = value;
  };
  setText(".portfolioHero h1", seriesTitle);
  setText(".portfolioHero p:last-child", seriesStatement);
  setText(".featuredText p", series.code);
  setText(".featuredText small", series.titleJa);
  setText(".overviewHead h2", `${visible.length} works in this series.`);

  const main = visible[0];
  const hero = doc.querySelector(".featuredImage img") as HTMLImageElement | null;
  if (hero && main) {
    hero.src = imageFor(main, images);
    hero.alt = workTitle(main);
    hero.setAttribute("data-bulk-id", main.id);
  }
  if (!main) {
    const featured = doc.querySelector(".featured");
    if (featured) featured.textContent = "作品はまだありません。";
  }
  setText(".featuredText h2", main ? workTitle(main) : "");
  setText(".featuredText span", main ? workCaption(main) : "");

  const thumbs = doc.querySelector(".thumbGrid");
  if (thumbs) {
    thumbs.replaceChildren();
    visible.forEach((work) => {
      const a = doc.createElement("a");
      a.className = "thumb";
      a.href = "#";
      a.setAttribute("data-bulk-id", work.id);
      const img = doc.createElement("img");
      img.src = imageFor(work, images);
      img.alt = workTitle(work);
      img.loading = "lazy";
      const badge = doc.createElement("span");
      badge.textContent = work.id;
      a.append(img, badge);
      thumbs.append(a);
    });
  }
  const grid = doc.querySelector(".workGrid");
  if (grid) {
    grid.replaceChildren();
    visible.slice(1).forEach((work) => {
      const article = doc.createElement("article");
      article.className = "workCard";
      article.id = "work-" + work.id.toLowerCase();
      article.setAttribute("data-bulk-id", work.id);
      const img = doc.createElement("img");
      img.src = imageFor(work, images);
      img.alt = workTitle(work);
      img.loading = "lazy";
      const details = doc.createElement("div");
      const id = doc.createElement("p");
      id.textContent = work.id;
      const title = doc.createElement("h2");
      title.textContent = workTitle(work);
      const caption = doc.createElement("span");
      caption.textContent = workCaption(work);
      details.append(id, title, caption);
      article.append(img, details);
      grid.append(article);
    });
  }
  return "<!DOCTYPE html>\n" + doc.documentElement.outerHTML;
}

function SinglePage({
  html, width, selected, onPick, editable, title, scrollRatio, onScrollRatio,
}: {
  html: string; width: number; selected: Set<string>;
  onPick: (id: string) => void; editable: boolean; title: string;
  scrollRatio: number; onScrollRatio: (ratio: number) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(1700);
  const [zoom, setZoom] = useState(0.6);
  const wrapper = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    const target = scrollRatio * Math.max(0, node.scrollHeight - node.clientHeight);
    if (Math.abs(node.scrollTop - target) > 2) node.scrollTop = target;
  }, [scrollRatio, zoom, height]);

  useEffect(() => {
    const node = wrapper.current;
    if (!node) return;
    const recalc = () => setZoom(Math.min(1, Math.max(0.18, (node.clientWidth - 4) / width)));
    const observer = new ResizeObserver(recalc);
    observer.observe(node);
    recalc();
    return () => observer.disconnect();
  }, [width]);

  function inspect() {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    const updateHeight = () => setHeight(Math.max(600, doc.documentElement.scrollHeight, doc.body.scrollHeight));
    doc.querySelectorAll<HTMLElement>("[data-bulk-id]").forEach((el) => {
      el.classList.toggle("bulk-selected", selected.has(el.dataset.bulkId ?? ""));
      if (editable) {
        el.onclick = (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (el.dataset.bulkId) onPick(el.dataset.bulkId);
        };
      }
    });
    updateHeight();
    doc.fonts?.ready.then(updateHeight).catch(() => {});
    doc.querySelectorAll("img").forEach((img) => {
      if (!img.complete) img.addEventListener("load", updateHeight, { once: true });
    });
  }

  useEffect(() => {
    const doc = frame.current?.contentDocument;
    doc?.querySelectorAll<HTMLElement>("[data-bulk-id]").forEach((el) =>
      el.classList.toggle("bulk-selected", selected.has(el.dataset.bulkId ?? "")));
  }, [selected]);

  return (
    <section className={styles.previewPage} ref={wrapper} aria-label={title}>
      <header className={styles.previewLabel}>{title}</header>
      <div className={styles.previewViewport} data-testid="preview-scroll" ref={scroller}
        onScroll={(event) => {
          const node = event.currentTarget;
          const ratio = node.scrollTop / Math.max(1, node.scrollHeight - node.clientHeight);
          if (Math.abs(ratio - scrollRatio) > 0.002) onScrollRatio(ratio);
        }}>
        <div style={{ width: width * zoom, height: height * zoom, position: "relative", margin: "0 auto" }}>
          <iframe
            title={title}
            sandbox="allow-same-origin"
            ref={frame}
            srcDoc={html}
            onLoad={inspect}
            style={{
              border: 0, width, height, transform: `scale(${zoom})`,
              transformOrigin: "top left", position: "absolute", inset: 0,
              background: "#050504",
            }}
          />
        </div>
      </div>
    </section>
  );
}

export default function FullPagePreview({
  original, edited, selected, onPick, imageUrls, compare, device, locale,
}: Props) {
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [scrollRatio, setScrollRatio] = useState(0);
  const templateSlug = original?.slug ?? "canvas-botanical-studies";
  useEffect(() => {
    let active = true;
    setError("");
    setSource("");
    fetch("/works/" + encodeURIComponent(templateSlug), { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw Error("ページを取得できません (" + response.status + ")");
        return response.text();
      })
      .then((html) => { if (active) setSource(html); })
      .catch((reason) => { if (active) setError(String(reason)); });
    return () => { active = false; };
  }, [templateSlug, retry]);

  const before = useMemo(() => source ? prepareHTML(source, original, {}, locale) : "", [source, original, locale]);
  const after = useMemo(() => source ? prepareHTML(source, edited, imageUrls, locale) : "", [source, edited, imageUrls, locale]);
  const width = device === "desktop" ? 1280 : 390;

  if (error) return <div role="alert">{error} <button data-testid="retry-preview" onClick={() => setRetry((n) => n + 1)}>プレビューを再読み込み</button></div>;
  if (!source) return <p role="status">実際の公開ページのレイアウトを読み込んでいます…</p>;
  return (
    <div className={styles.previewPair} data-testid="full-page-preview"
      style={{ gridTemplateColumns: compare ? "repeat(2, minmax(0, 1fr))" : "minmax(0, 1fr)" }}>
      {compare && <SinglePage html={before || "<p>新規シリーズ（公開前）</p>"}
        width={width} title="変更前（公開ページのデータ）"
        selected={new Set()} onPick={onPick} editable={false}
        scrollRatio={scrollRatio} onScrollRatio={setScrollRatio} />}
      <SinglePage html={after} width={width} title={compare ? "変更後（下書き）" : "編集ページ全体"}
        selected={selected} onPick={onPick} editable
        scrollRatio={scrollRatio} onScrollRatio={setScrollRatio} />
    </div>
  );
}
