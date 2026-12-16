"use client";
import { useEffect, useRef, useState } from "react";
import { verifyTarget, place, position, enablePan } from "./compare/snapshot";
import type { SavedPhotoDraft } from "./drafts";
import styles from "./page.module.css";

export default function Board({
  html,
  phone,
  compare,
  draft,
  selected,
  select,
  ready,
  change,
  blocked,
}: {
  html: string;
  phone: boolean;
  compare: boolean;
  draft?: SavedPhotoDraft;
  selected: boolean;
  select: () => void;
  change: Parameters<typeof enablePan>[2];
  blocked: boolean;
  ready: (value: boolean) => void;
}) {
  const [width, height] = phone ? [390, 844] : [1280, 900];
  const area = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [length, setLength] = useState(0);
  const focusedFile = useRef<Blob>(undefined);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const count = compare ? 2 : 1;
  useEffect(() => {
    const measure = () =>
      setScale(
        Math.min(
          1,
          (area.current!.clientWidth - (compare ? 12 : 0)) / count / width,
          (window.innerHeight * 0.74) / height,
        ),
      );
    const observer = new ResizeObserver(measure);
    observer.observe(area.current!);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [width, height, count, compare]);

  // 調整中はデコード済みの写真を再利用する。
  const file = draft?.file;
  const latest = useRef(draft);
  const redraw = useRef<() => void>(undefined);
  useEffect(() => {
    latest.current = draft;
    redraw.current?.();
  }, [draft]);
  const photoRef = useRef<HTMLImageElement>(undefined);
  useEffect(() => {
    if (!file) return;
    const photo = new Image();
    photo.src = URL.createObjectURL(file);
    photoRef.current = photo;
    return () => {
      URL.revokeObjectURL(photo.src);
      photoRef.current = undefined;
    };
  }, [file]);

  useEffect(() => {
    if (loaded !== (compare ? 3 : 1)) return;
    const docs = Array.from(
      area.current!.querySelectorAll("iframe"),
      (frame) => frame.contentDocument!,
    );

    let active = true;
    let cleanup = () => {};

    async function prepare() {
      await Promise.all(docs.map((d) => d.fonts.ready));
      if (!active) return;
      const targets = docs.map(verifyTarget);
      const img = targets[count - 1];

      const originalStyle = img.style.cssText;
      let box: HTMLElement = img;
      if (file) {
        const photo = photoRef.current!;
        if (!photo.naturalWidth) await photo.decode();
        if (!active) return;
        box = place(img, photo);
        let pan = position(box, latest.current!);
        if (!compare) enablePan(box, () => pan, change);
        redraw.current = () => {
          pan = position(box, latest.current!);
          setLength(
            Math.max(...docs.map((d) => d.documentElement.scrollHeight)),
          );
        };
      }
      if (!compare) {
        box.style.pointerEvents = "auto";
        if (!file) {
          box.style.cursor = "pointer";
          box.onclick = select;
        }
        if (selected) box.style.outline = "4px solid #ff3030";
      }
      cleanup = () => {
        box.onclick = null;
        if (box !== img) box.remove();
        img.style.cssText = originalStyle;
      };
      setLength(Math.max(...docs.map((d) => d.documentElement.scrollHeight)));
      setError("");
      ready(true);
    }
    prepare().catch(() => {
      if (active) {
        setError(
          "画像または掲載箇所を確認できません。再読み込みしてください。",
        );
        ready(false);
      }
    });
    return () => {
      active = false;
      redraw.current = undefined;
      cleanup();
    };
  }, [loaded, html, file, compare, selected, count, ready, select, change]);

  const viewport = height * scale;
  const range = Math.max(0, length - height);
  function move(fraction: number) {
    const el = scroller.current!;
    el.scrollTo({
      top: (el.scrollHeight - el.clientHeight) * fraction,
      behavior: "instant",
    });
    sync();
  }
  function jump() {
    const view = scroller.current!.querySelector("iframe")!.contentWindow!;
    const target =
      view.document.querySelector("[data-comparison-slot]") ??
      view.document.querySelector("[data-editor-slot]");
    const rect = target?.getBoundingClientRect();
    if (rect && range)
      move(
        (rect.top + view.scrollY + (rect.height - height) / 2) /
          Math.max(1, view.document.documentElement.scrollHeight - height),
      );
  }
  function sync() {
    const el = scroller.current!;
    const fraction =
      el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight);
    for (const frame of Array.from(el.querySelectorAll("iframe"))) {
      const view = frame.contentWindow!;
      view.scrollTo({
        behavior: "instant",
        top: Math.round(
          (view.document.documentElement.scrollHeight - height) * fraction,
        ),
      });
    }
    setProgress(Math.round(fraction * 100));
  }
  useEffect(() => {
    if (!length || !scale) return;
    if (file && file !== focusedFile.current && redraw.current) {
      focusedFile.current = file;
      jump();
    } else sync();
  }, [length, scale, height, file]);
  return (
    <div ref={area}>
      {error && <p role="alert">{error}</p>}
      <div className={styles.tools}>
        <span className={styles.dimensions}>
          英語トップページ　{width} × {height} px
        </span>
        <button onClick={() => move(0)}>先頭</button>
        <button onClick={jump}>メイン作品</button>
        <button onClick={() => move(1)}>末尾</button>
      </div>
      <div className={styles.board} data-board>
        {compare && (
          <div className={styles.labels}>
            <strong>変更前</strong>
            <strong>下書き反映後</strong>
          </div>
        )}
        <div
          className={styles.scroll}
          ref={scroller}
          onScroll={sync}
          tabIndex={0}
          style={{ height: viewport }}
        >
          <div style={{ height: Math.max(viewport, length * scale) }}>
            <div
              className={styles.pair}
              style={{
                height: viewport,
                gridTemplateColumns: compare ? undefined : "1fr",
              }}
            >
              {Array.from({ length: count }, (_, i) => (
                <div key={i} className={styles.column}>
                  <div
                    style={{
                      width: width * scale,
                      height: viewport,
                      overflow: "clip",
                    }}
                  >
                    <iframe
                      sandbox="allow-same-origin"
                      tabIndex={-1}
                      referrerPolicy="no-referrer"
                      title={
                        compare
                          ? i
                            ? "下書きの比較表示"
                            : "変更前の比較表示"
                          : "編集するページ"
                      }
                      srcDoc={html}
                      style={{
                        width,
                        height,
                        transform: `scale(${scale})`,
                        pointerEvents: compare || blocked ? "none" : "auto",
                      }}
                      onLoad={() => setLoaded((prev) => prev | (1 << i))}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className={styles.position}>
          <span>{compare ? "左右連動" : "ページ位置"}</span>
          <input
            type="range"
            aria-label="ページ内の位置"
            value={progress}
            min="0"
            max="100"
            onChange={(event) => move(Number(event.target.value) / 100)}
          />
          <span>{progress}%</span>
        </div>
      </div>
    </div>
  );
}
