"use client";

import { useEffect, useRef, useState } from "react";
import { pageDrafts, type SavedPhotoDraft } from "../drafts";
import { matches, place, snapshot, type Snapshot } from "./snapshot";
import styles from "./page.module.css";

const pages = { home: "/", works: "/projects/botanical-portraits" };
const devices = { pc: [1280, 900], phone: [390, 844] };
type PageKey = keyof typeof pages;
type Data = { source: Snapshot; drafts: SavedPhotoDraft[]; path: string };
type Change = Awaited<ReturnType<typeof place>>;

async function loadSource(page: PageKey, signal: AbortSignal, local: boolean) {
  if (!local) {
    try {
      const result = await fetch("/ja/kanri-demo/visual/compare/published?page=" + page, { signal, cache: "no-store" });
      if (result.ok) {
        const { html, origin } = await result.json();
        return snapshot(html, origin, true);
      }
    } catch {
      if (signal.aborted) throw Error();
    }
  }
  const result = await fetch(pages[page], { signal, cache: "no-store" });
  if (!result.ok) throw Error();
  return snapshot(await result.text(), location.origin, false);
}

export default function Comparison() {
  const [page, setPage] = useState<PageKey>();
  const [phone, setPhone] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [local, setLocal] = useState(false);
  const [data, setData] = useState<Data>();
  const [error, setError] = useState(false);
  const [width, height] = phone ? devices.phone : devices.pc;
  useEffect(() => {
    setPage(new URLSearchParams(location.search).get("page") === "works" ? "works" : "home");
    setPhone(window.innerWidth < 700);
  }, []);

  useEffect(() => {
    if (!page) return;
    const controller = new AbortController();
    const { signal } = controller;
    setData(undefined);
    setError(false);
    Promise.all([loadSource(page, signal, local), pageDrafts(pages[page])])
      .then(([source, drafts]) => {
        if (!signal.aborted) setData({ source, drafts, path: pages[page] });
      })
      .catch(() => { if (!signal.aborted) setError(true); });
    return () => controller.abort();
  }, [page, refresh, local]);

  return (
    <main className={styles.app}>
      <header className={styles.header}>
        <div><a href="/ja/kanri-demo/visual">‹ 画像管理室に戻る</a><h1>公開前の比較</h1></div>
        <div className={styles.controls}>
          <select aria-label="比較するページ" value={page || "home"} onChange={event => {
            const next = event.target.value as PageKey;
            history.replaceState(null, "", "?page=" + next);
            setLocal(false);
            setPage(next);
          }}>
            <option value="home">トップページ（英語）</option>
            <option value="works">ボタニカル作品</option>
          </select>
          <div className={styles.toggle}>
            <button aria-pressed={!phone} onClick={() => setPhone(false)}>PC</button>
            <button aria-pressed={phone} onClick={() => setPhone(true)}>スマートフォン</button>
          </div>
          <button onClick={() => { setLocal(false); setRefresh(n => n + 1); }}>再読み込み</button>
        </div>
      </header>
      {error ? <p role="alert">ページまたは下書きを読み込めませんでした。ブラウザーの保存設定をご確認ください。</p>
        : !data ? <p role="status">公開ページとこのブラウザーの下書きを確認しています…</p>
        : <Panels key={page + String(phone) + refresh} data={data} width={width} height={height}
            onFailure={() => data.source.live ? setLocal(true) : setError(true)} />}
      <p className={styles.note}>保存した下書きだけを表示します。この画面から公開・保存はできません。</p>
    </main>
  );
}

function Panels({ data, width, height, onFailure }: {
  data: Data; width: number; height: number; onFailure: () => void;
}) {
  const { source, drafts, path } = data;
  const left = useRef<HTMLIFrameElement>(null);
  const right = useRef<HTMLIFrameElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [changes, setChanges] = useState<Change[]>([]);
  const [length, setLength] = useState(0);
  const [progress, setProgress] = useState(0);
  const position = useRef<number>();
  const [invalid, setInvalid] = useState(false);
  const failure = useRef(onFailure);
  failure.current = onFailure;

  useEffect(() => {
    const measure = () => {
      const column = (area.current!.clientWidth - 12) / 2;
      setScale(Math.min(1, column / width, window.innerHeight * 0.69 / height));
    };
    const observer = new ResizeObserver(measure);
    window.addEventListener("resize", measure);
    observer.observe(area.current!);
    measure();
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [width, height]);

  useEffect(() => {
    if (loaded !== 3) return;
    let active = true;
    const urls: string[] = [];
    async function prepare() {
      const a = left.current!.contentDocument!;
      const b = right.current!.contentDocument!;
      for (const doc of [a, b]) {
        if (!doc.querySelector("main") || Array.from(doc.images).some(img => !img.naturalWidth)
            || Array.from(doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).some(link => !link.sheet)) {
          throw Error();
        }
        await doc.fonts.ready;
      }
      if (!active) return;
      const before = matches(a, path, source, drafts);
      const after = matches(b, path, source, drafts);
      const positions = (doc: Document) => JSON.stringify([
        doc.documentElement.scrollHeight,
        ...Array.from(doc.querySelectorAll("header, main, section, article, main img, footer"))
          .map(el => el.getBoundingClientRect().toJSON()),
      ]);
      const layout = positions(a);
      if (layout !== positions(b) || before.length !== after.length ||
          after.some((item, i) => item.draft.key !== before[i].draft.key)) {
        setInvalid(true);
        return;
      }
      const results: Change[] = [];
      for (const { img, draft } of after) {
        if (!active) return;
        const url = URL.createObjectURL(draft.file);
        urls.push(url);
        try { results.push(await place(img, draft, url)); }
        catch { /* 読み込めない写真は件数に含めず、未反映として案内する。 */ }
      }
      if (!active) return;
      if (positions(b) !== layout) {
        setInvalid(true);
        return;
      }
      setChanges(results);
      setLength(a.documentElement.scrollHeight);
    }
    prepare().catch(() => { if (active) failure.current(); });
    return () => {
      active = false;
      urls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [loaded, data, path, source, drafts]);

  // 外側にスクロール領域を一つだけ持ち、両側を常に同じ座標へ移動する。
  const viewport = height * scale;
  const range = Math.max(0, length - height);
  const moveTo = (y: number) => {
    if (scroller.current) scroller.current.scrollTop = y * scale;
  };
  const sync = () => {
    const el = scroller.current!;
    const fraction = el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight);
    const y = Math.round(range * fraction);
    position.current = y;
    left.current?.contentWindow?.scrollTo(0, y);
    right.current?.contentWindow?.scrollTo(0, y);
    setProgress(Math.round(fraction * 100));
  };
  const ready = length > 0;
  useEffect(() => {
    if (!ready || !scale) return;
    const initial = changes.length ? changes[0].top - height / 2 : 0;
    scroller.current!.scrollTop = (position.current ?? initial) * scale;
  }, [ready, scale, changes, height]);
  return (
    <div ref={area}>
      {!source.live && <p role="alert" className={styles.warning}>
        公開版を取得できなかったため、試作版を基準にしています。公開中の表示とは異なる場合があります。
      </p>}
      <div className={styles.tools}>
        <span role="status">{invalid ? "左右の配置が一致しないため比較を停止しました。" :
          !ready ? "画像と配置を照合中…" : drafts.length === 0 ? "このページの保存済み下書きはありません。" :
          `下書き ${changes.length} / ${drafts.length} 件を反映`}</span>
        <span className={styles.dimensions}>{width} × {height} px</span>
        <button disabled={!ready} onClick={() => moveTo(0)}>先頭</button>
        {changes.map((item, i) =>
          <button key={item.id} title={item.id} onClick={() => moveTo(item.top - height / 2)}>
            変更 {i + 1} ・ {item.name}
          </button>
        )}
        <button disabled={!ready} onClick={() => moveTo(range)}>末尾</button>
      </div>
      {ready && drafts.length > changes.length && <p className={styles.warning} role="alert">
        未反映の下書きがあります。管理室で編集箇所IDと元画像、写真ファイルを確認してください。
      </p>}
      <div className={styles.board}>
        <div className={styles.labels}>
          <strong>{source.live ? "現在の公開ページ" : "試作版（変更前）"}</strong>
          <strong>{changes.length ? "下書き反映後" : "下書き未反映"}</strong>
        </div>
        <div className={styles.scroll} ref={scroller} onScroll={sync} tabIndex={0}
             aria-label="左右のページを一緒にスクロール" style={{ height: viewport }}>
          <div style={{ height: Math.max(viewport, length * scale) }}>
            <div className={styles.pair} style={{ height: viewport, visibility: ready ? "visible" : "hidden" }}>
              {[left, right].map((ref, i) => (
                <div className={styles.column} key={i}>
                  <div style={{ width: width * scale, height: viewport, overflow: "clip" }}>
                    <iframe ref={ref} sandbox="allow-same-origin" tabIndex={-1} referrerPolicy="no-referrer"
                      title={i ? "下書きの比較表示" : "変更前の比較表示"} srcDoc={source.html}
                      style={{ width, height, transform: `scale(${scale})` }}
                      onLoad={() => setLoaded(prev => prev | (1 << i))} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className={styles.position}>
          <span>左右連動</span>
          <input type="range" aria-label="ページ内の位置" value={progress} min="0" max="100"
            onChange={event => moveTo(Number(event.target.value) * range / 100)} />
          <span>{progress}%</span>
        </div>
      </div>
    </div>
  );
}
