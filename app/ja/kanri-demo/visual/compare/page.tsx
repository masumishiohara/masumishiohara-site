"use client";

import { useEffect, useRef, useState } from "react";
import { pageDrafts } from "../drafts";
import { matches, place } from "./snapshot";
import { inspect, pages, loadSource, type Data, type PageKey, type Review } from "./review";
import ReviewSheet, { Details, type Change, type Session } from "./ReviewSheet";
import styles from "./page.module.css";

const devices = { pc: [1280, 900], phone: [390, 844] };
const emptySession: Session = { signature: "", checks: {} };

export default function Comparison() {
  const [page, setPage] = useState<PageKey>();
  const [phone, setPhone] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [local, setLocal] = useState(false);
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");
  const [session, setSession] = useState<Session>(emptySession);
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
    setError("");
    setSession(emptySession);
    Promise.all([
      loadSource(page, signal, local).catch(() => { throw Error("公開元と試作版のページを取得できません。"); }),
      pageDrafts(pages[page]).catch(() => { throw Error("ブラウザーの保存領域を読み取れません。"); }),
    ])
      .then(([source, drafts]) => {
        if (!signal.aborted) setData({ source, drafts, path: pages[page], page });
      })
      .catch(reason => { if (!signal.aborted) setError(reason.message); });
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
      {error ? <p role="alert">検証失敗 ・ 本番確認未完了　{error}</p>
        : !data ? <p role="status">公開ページとこのブラウザーの下書きを確認しています…</p>
        : <Panels key={page + String(phone) + refresh} data={data} width={width} height={height}
            session={session} update={setSession}
            onFailure={() => data.source.live ? setLocal(true) : setError("画像・スタイルの読み込みまたは照合に失敗しました。")} />}
      <p className={styles.note}>保存した下書きだけを表示します。公開ページや下書きは変更されません。</p>
    </main>
  );
}

function Panels({ data, width, height, onFailure, session, update }: {
  session: Session; update: (session: Session) => void;
  data: Data; width: number; height: number; onFailure: () => void;
}) {
  const { source, drafts, path } = data;
  const left = useRef<HTMLIFrameElement>(null);
  const right = useRef<HTMLIFrameElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [review, setReview] = useState<Review>();
  const [selectedId, setSelectedId] = useState("");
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
    const controller = new AbortController();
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
      const report = await inspect(data, a, controller.signal);
      if (!active) return;
      const results: Change[] = [];
      for (const { img, draft } of after) {
        if (!active) return;
        const row = report.rows.find(row => row.draft === draft);
        if (!row || row.error) continue;
        const url = URL.createObjectURL(draft.file);
        urls.push(url);
        try { results.push(await place(img, draft, url)); }
        catch { row.error = "下書き写真をデコードできません。"; }
      }
      if (!active) return;
      if (positions(b) !== layout) {
        setInvalid(true);
        return;
      }
      if (session.signature !== report.signature || results.length !== drafts.length) {
        update({ signature: report.signature, checks: {}, stale: session.stale || (session.signature && session.signature !== report.signature ? "比較元または下書きが変更されました。" : undefined) });
      }
      setReview(report);
      setChanges(results);
      setLength(a.documentElement.scrollHeight);
    }
    prepare().catch(() => { if (active) failure.current(); });
    return () => {
      active = false;
      controller.abort();
      urls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [loaded, data, path, source, drafts]);

  // 外側にスクロール領域を一つだけ持ち、両側を常に同じ座標へ移動する。
  const viewport = height * scale;
  const range = Math.max(0, length - height);
  const moveTo = (y: number) => {
    if (scroller.current) scroller.current.scrollTop = y * scale;
  };
  const jump = (item: Change) => {
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    setSelectedId(item.id);
    moveTo(item.top - height / 2);
    area.current?.querySelector("[data-board]")?.scrollIntoView({ block: "start" });
  };
  const sync = () => {
    const el = scroller.current!;
    const fraction = el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight);
    const y = Math.round(range * fraction);
    position.current = y;
    const visible = changes.filter(item => item.top >= y && item.top <= y + height);
    setSelectedId(previous => visible.some(item => item.id === previous) ? previous : visible[0]?.id || "");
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
  const current = changes.find(item => item.id === selectedId) || (position.current === undefined ? changes[0] : undefined);
  const currentRow = review?.rows.find(row => row.target?.slotId === current?.id);
  return (
    <div ref={area}>
      {!source.live && <p role="alert" className={styles.warning}>
        <strong>本番確認未完了</strong>　{source.fallbackReason}試作版を代替表示しています。
      </p>}
      {session.stale && <p role="alert" className={styles.warning}>
        {session.stale}以前の確認結果は無効です。再読み込みしてください。
      </p>}
      <div className={styles.tools}>
        <span role="status">{invalid ? "検証失敗 ・ 左右の配置が一致しないため比較を停止しました。" :
          !ready ? "画像と配置を照合中…" : drafts.length === 0 ? "検証未完了 ・ このページの保存済み下書きはありません。" :
          `下書き ${changes.length} / ${drafts.length} 件を反映`}</span>
        {ready && <a className={styles.jump} href="#review">最終確認票を見る ↓</a>}
        {ready && <a className={styles.jump} href="#rehearsal">公開手順のリハーサル ↓</a>}
        <span className={styles.dimensions}>{width} × {height} px</span>
        <button disabled={!ready} onClick={() => moveTo(0)}>先頭</button>
        {changes.map((item, i) =>
          <button key={item.id} title={item.id} onClick={() => jump(item)}>
            変更 {i + 1} ・ {item.name}
          </button>
        )}
        <button disabled={!ready} onClick={() => moveTo(range)}>末尾</button>
      </div>
      {ready && drafts.length > changes.length && <p className={styles.warning} role="alert">
        検証失敗 ・ 未反映の下書きがあります。最終確認票で理由を確認してください。
      </p>}
      <div className={styles.board} data-board>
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
      {current && currentRow && (
        <div className={styles.current}>
          <div className={styles.heading}>
            <strong>表示中　{currentRow.target?.label}</strong>
            <a className={styles.jump} href="#review">最終確認票を見る ↓</a>
          </div>
          <Details row={currentRow} change={current} />
        </div>
      )}
      {ready && review && left.current?.contentDocument &&
        <ReviewSheet data={data} review={review} changes={changes} phone={width === devices.phone[0]}
          session={session} update={update} jump={jump} doc={left.current.contentDocument} activeId={current?.id || ""} />}
    </div>
  );
}
