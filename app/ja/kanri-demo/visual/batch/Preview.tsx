import { useEffect, useRef, useState } from "react";
import { render, template, type Sources, type TextField } from "./render";
import { baseline, type Catalog } from "./catalog";
import styles from "./batch.module.css";

type Props = {
  catalog: Catalog;
  path: string;
  urls: Sources;
  phone: boolean;
  ja: boolean;
  compare: boolean;
  selected: Set<string>;
  pick: (id: string) => void;
  drop: (files: File[], id: string) => void;
  editText: (field: TextField) => void;
  report: (errors: string[]) => void;
};
export default function Preview(props: Props) {
  const { catalog, path, urls, phone, ja, compare, selected } = props;
  const [w, h] = phone ? [390, 844] : [1280, 900];
  const board = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [pages, setPages] = useState<ReturnType<typeof render>[]>([]);
  const [error, setError] = useState("");
  const [reload, retry] = useState(0);
  const current = useRef(props);
  current.current = props;
  const progress = useRef(0);
  useEffect(() => {
    const measure = () =>
      setScale(
        Math.min(
          1,
          (board.current!.clientWidth - (compare ? 10 : 0)) /
            (compare ? 2 : 1) /
            w,
          (innerHeight * 0.76) / h,
        ),
      );
    const observer = new ResizeObserver(measure);
    observer.observe(board.current!);
    measure();
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [w, h, compare]);
  useEffect(() => {
    progress.current = 0;
    setPages([]);
  }, [path, compare]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      () =>
        template(path)
          .then((source) => {
            if (!active) return;
            const result = render(source, path, catalog, urls, ja, !compare);
            setPages(
              compare
                ? [render(source, path, baseline, {}, ja, false), result]
                : [result],
            );
            setError("");
          })
          .catch(() => {
            if (active) {
              setPages([]);
              current.current.report([
                "ページの取得または本文の照合に失敗 " + path,
              ]);
              setError(
                "全体表示に失敗しました。接続とページの構成を確認してください。",
              );
            }
          }),
      140,
    );
    return () => {
      clearTimeout(timer);
      active = false;
    };
  }, [catalog, path, urls, ja, compare, reload]);
  function highlight() {
    for (const f of board.current?.querySelectorAll("iframe") ?? []) {
      f.contentDocument
        ?.querySelectorAll<HTMLElement>("[data-work-id]")
        .forEach((img) =>
          img.toggleAttribute(
            "data-picked",
            !compare && current.current.selected.has(img.dataset.workId!),
          ),
        );
    }
  }
  useEffect(highlight, [selected, compare]);
  function loaded(frame: HTMLIFrameElement, index: number) {
    const doc = frame.contentDocument!;
    if (!doc.querySelector("main")) return;
    const view = frame.contentWindow!;
    const work = (event: Event) =>
      (event.target as HTMLElement)?.closest<HTMLElement>("[data-work-id]")
        ?.dataset.workId;
    doc.onclick = (e) => {
      e.preventDefault();
      const id = work(e);
      if (id) current.current.pick(id);
      if (compare) return;
      const field = pages[index].fields.find(
        (f) => f.key === (e.target as HTMLElement).dataset.textKey,
      );
      if (field) current.current.editText(field);
    };
    doc.ondragover = (e) => e.preventDefault();
    doc.ondrop = (e) => {
      e.preventDefault();
      const id = work(e);
      if (!compare && id && e.dataTransfer)
        current.current.drop(Array.from(e.dataTransfer.files), id);
    };
    const range = (v: Window) =>
      Math.max(0, v.document.documentElement.scrollHeight - v.innerHeight);
    view.scrollTo(0, range(view) * progress.current);
    view.onscroll = () => {
      const amount = range(view);
      if (!amount) return;
      progress.current = view.scrollY / amount;
      if (compare)
        for (const other of board.current!.querySelectorAll("iframe")) {
          const target = other.contentWindow!;
          if (
            other !== frame &&
            Math.abs(target.scrollY - range(target) * progress.current) > 1
          )
            target.scrollTo({top: progress.current * range(target), behavior: "instant"});
        }
    };
    if (index === pages.length - 1) {
      const issues = new Set<string>();
      const check = (img: HTMLImageElement) => {
        if (img.complete && !img.naturalWidth)
          issues.add("画像欠損 " + img.dataset.workId);
        if (
          img.closest(".workCard,.featuredImage") &&
          view.getComputedStyle(img).objectFit !== "contain"
        )
          issues.add("意図しないトリミング " + img.dataset.workId);
        const card = img.closest(".workCard,.thumb");
        if (
          card &&
          card.querySelector(".workCard p,.thumb span")?.textContent !==
            img.dataset.workId
        )
          issues.add("IDとキャプションの不一致 " + img.dataset.workId);
      };
      doc
        .querySelectorAll<HTMLImageElement>("img[data-work-id]")
        .forEach(check);
      doc.addEventListener(
        "error",
        (e) => {
          const img = e.target as HTMLImageElement;
          if (img.dataset?.workId) {
            check(img);
            current.current.report([...issues]);
          }
        },
        true,
      );
      current.current.report([...issues]);
    }
    highlight();
  }
  return (
    <div ref={board} className={styles.board} data-pages>
      {error ? (
        <p role="alert">
          {error} <button onClick={() => retry((n) => n + 1)}>再読込</button>
        </p>
      ) : !pages.length ? (
        <p>ページを取得中…</p>
      ) : null}
      <div className={styles.pair}>
        {pages.map((page, i) => (
          <div key={i}>
            <div className={styles.label}>
              {compare
                ? i
                  ? "変更後"
                  : "変更前"
                : "写真をクリックして複数選択"}{" "}
              ・ {w}px
            </div>
            <div
              style={{
                width: w * scale,
                height: h * scale,
                overflow: "hidden",
              }}
            >
              <iframe
                title={compare ? (i ? "変更後" : "変更前") : "ページ全体"}
                style={{ width: w, height: h, transform: `scale(${scale})` }}
                sandbox="allow-same-origin"
                srcDoc={page.html}
                onLoad={(e) => loaded(e.currentTarget, i)}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
