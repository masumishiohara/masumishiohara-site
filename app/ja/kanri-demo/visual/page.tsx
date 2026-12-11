"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./page.module.css";

type Page = { path: string; label: string; note: string };
type ImageItem = { index: number; alt: string; src: string; top: number; position: string };
const PAGES: Page[] = [
  { path: "/", label: "トップページ（英語）", note: "実際のトップページ全体を表示" },
  { path: "/ja", label: "日本語トップページ", note: "画像がない場合も、そのまま表示" },
  { path: "/ja/works", label: "日本語の作品掲載ページ", note: "Sanityから公開されている作品を表示" },
  { path: "/projects/growth-process", label: "成長プロセス", note: "掲載作品と額装部分を確認" },
  { path: "/projects/botanical-portraits", label: "ボタニカル作品", note: "プロジェクト内の配置を確認" },
];

const frameWidth = 1280;

export default function VisualSelectorPage() {
  const [path, setPath] = useState("/");
  const [viewWidth, setViewWidth] = useState(850);
  const [pageHeight, setPageHeight] = useState(1000);
  const [images, setImages] = useState<ImageItem[]>([]);
  const [selected, setSelected] = useState<ImageItem | null>(null);
  const [status, setStatus] = useState("ページを読み込んでいます…");
  const [overview, setOverview] = useState(true);
  const [showFinal, setShowFinal] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const highlightedRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const element = wrapperRef.current;
    if (!element) return;
    const measure = () => setViewWidth(Math.max(300, element.clientWidth - 4));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const markImage = useCallback((img: HTMLImageElement, items: ImageItem[]) => {
    if (highlightedRef.current) {
      highlightedRef.current.style.removeProperty("outline");
      highlightedRef.current.style.removeProperty("outline-offset");
      highlightedRef.current.style.removeProperty("box-shadow");
    }
    const i = items.findIndex(item => item.src === img.currentSrc && item.alt === img.alt);
    const nodes = iframeRef.current?.contentDocument?.querySelectorAll("main img, header img, footer img");
    let idx = -1;
    if (nodes) idx = Array.from(nodes).indexOf(img);
    const item = items[idx >= 0 ? idx : Math.max(i, 0)] || null;
    if (!item) return;
    img.style.setProperty("outline", "8px solid #ec3f2e", "important");
    img.style.setProperty("outline-offset", "5px", "important");
    img.style.setProperty("box-shadow", "0 0 0 4px white", "important");
    highlightedRef.current = img;
    setSelected(item);
    setShowFinal(false);
  }, []);

  const onFrameLoad = useCallback(() => {
    const frame = iframeRef.current;
    if (!frame) return;
    let doc: Document;
    try {
      if (!frame.contentDocument) throw new Error("unavailable");
      doc = frame.contentDocument;
      // プレビューのiframeはページ全体の高さに伸びるため、svh指定のヒーローが無制限に伸びないようにする。
      // 実サイトのCSSではなく、このiframe内の表示だけを補正する。
      if (frame.contentWindow?.location.pathname === "/") {
        doc.querySelector<HTMLElement>("main > section:first-of-type")?.style.setProperty("min-height", "864px", "important");
      }
    } catch {
      setStatus("このページは埋め込み表示を許可していません。安全のためページを移動せずに停止しました。");
      return;
    }

    // 同一オリジンの公開ページを閲覧するだけ。公開・保存APIには一切接続しません。
    // ページ側のリンクやボタンは操作しない（誤った遷移や送信を防ぐ）。
    const updateImages = () => {
      const list = Array.from(doc.querySelectorAll<HTMLImageElement>("main img, header img, footer img"));
      const docHeight = Math.max(doc.documentElement.scrollHeight, doc.body?.scrollHeight || 0, 800);
      const data = list.map((img, i) => {
        const top = Math.max(0, img.getBoundingClientRect().top + (frame.contentWindow?.scrollY || 0));
        const percentage = Math.min(100, Math.round(top / docHeight * 100));
        return {
          index: i + 1,
          alt: img.alt || "説明の付いていない画像",
          src: img.currentSrc || img.src,
          top: percentage,
          position: percentage < 34 ? "ページ上部" : percentage < 68 ? "ページ中央付近" : "ページ下部",
        };
      });
      setPageHeight(Math.min(60000, docHeight + 16));
      setImages(data);
      setStatus(data.length ? "実際のページを表示しています。赤枠にしたい画像を、ページ上でクリックしてください。" : "このページにはクリックできる画像がありません。ほかのページを選んでください。");
      return data;
    };

    const initial = updateImages();
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!target || !(target as Element).closest) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      const image = (target as Element).closest("img");
      if (image && image.tagName.toLowerCase() === "img") {
        markImage(image as HTMLImageElement, initial);
      }
    };
    const onSubmit = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation(); };
    doc.addEventListener("click", onClick, true);
    doc.addEventListener("submit", onSubmit, true);

    // 選択とページレイアウトの照合だけ。ページ内の動作や投稿は行いません。
    const imageObserver = new MutationObserver(() => {
      const latest = updateImages();
      // 見た目が動いた場合にも選択情報がずれないようにする。
      if (latest.length === 0) setSelected(null);
    });
    imageObserver.observe(doc.body, { childList: true, subtree: true });
    return () => {
      doc.removeEventListener("click", onClick, true);
      doc.removeEventListener("submit", onSubmit, true);
      imageObserver.disconnect();
    };
  }, [markImage]);

  // iframeの同一ページ表示を切り替えるときは選択をリセット。
  const switchPage = (next: string) => {
    setPath(next);
    setSelected(null);
    setImages([]);
    setStatus("ページを読み込んでいます…");
    setPageHeight(1000);
    highlightedRef.current = null;
    setShowFinal(false);
  };

  const jumpTo = (item: ImageItem) => {
    const doc = iframeRef.current?.contentDocument;
    const node = doc?.querySelectorAll<HTMLImageElement>("main img, header img, footer img")[item.index - 1];
    if (!node) return;
    markImage(node, images);
    node.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const scale = overview ? Math.min(1, viewWidth / frameWidth) : 1;
  const displayedHeight = pageHeight * scale;

  return (
    <main className={styles.app}>
      <header className={styles.top}>
        <a href="/ja/kanri-demo" className={styles.back}>‹ 作品管理室に戻る</a>
        <div>
          <h1>実際のページを見て、変更場所を選ぶ</h1>
          <p>文字の名前だけではなく、ページ全体の中で選びます。</p>
        </div>
      </header>

      <div className={styles.warning}><strong>操作練習用です。</strong> ページの画像に赤枠を付けるだけで、本番サイトの変更・保存・公開は一切行いません。</div>

      <section className={styles.controls}>
        <label htmlFor="page-select">どのページを見ますか？</label>
        <select id="page-select" value={path} onChange={(event) => switchPage(event.target.value)}>
          {PAGES.map(page => <option value={page.path} key={page.path}>{page.label}</option>)}
        </select>
        <div className={styles.pager}>
          <button className={overview ? styles.active : styles.inactive} onClick={() => setOverview(true)}>ページ全体を縮小して見る</button>
          <button className={!overview ? styles.active : styles.inactive} onClick={() => setOverview(false)}>大きく見る</button>
        </div>
      </section>

      <div className={styles.content}>
        <section className={styles.viewer}>
          <div className={styles.bar}>
            <div><strong>実際のページの表示</strong><span>{path}（プレビュー環境内）</span></div>
            <span className={styles.tag}>閲覧専用</span>
          </div>
          <p className={styles.instruction}>👇 ページを上から下まで見て、変更したい画像を直接クリックしてください。画像が赤枠で囲まれます。</p>
          <div className={styles.browserScroll} ref={wrapperRef}>
            <div className={styles.scaledPage} style={{height: displayedHeight, width: overview ? frameWidth * scale : frameWidth}}>
              <iframe
                key={path}
                ref={iframeRef}
                src={path}
                onLoad={onFrameLoad}
                title="公開ページ全体の配置を確認する（閲覧専用）"
                className={styles.realPage}
                style={{width: frameWidth, height: pageHeight, transform: `scale(${scale})`}}
              />
            </div>
          </div>
        </section>

        <aside className={styles.sidebar}>
          <h2>今、どこの何を選んでいる？</h2>
          <p className={styles.muted}>画面内の画像を押すと、掲載されている位置も表示します。</p>
          {selected ? (
            <>
              <div className={styles.selection}><span>選択中</span><strong>{PAGES.find(page => page.path === path)?.label}</strong><strong>画像 {selected.index} / {images.length} 枚中</strong><strong>{selected.position}（上から約 {selected.top}%）</strong></div>
              <div className={styles.thumb}><img src={selected.src} alt={selected.alt}/></div>
              <p className={styles.alt}>画像の説明：{selected.alt}</p>
              <div className={styles.selectedNotice}>ページ全体の中で、<strong>赤枠が付いている画像</strong>を選んでいます。</div>
              <button className={styles.confirm} onClick={() => setShowFinal(true)}>この場所で間違いないか確認する</button>
              {showFinal && <div className={styles.final}><strong>確認画面（練習用）</strong><p>「{PAGES.find(page => page.path === path)?.label}」の {selected.position} にある、赤枠の画像が変更候補です。</p><p><strong>まだ画像変更・保存・公開は行っていません。</strong></p><button onClick={() => setShowFinal(false)}>元の表示に戻る</button></div>}
            </>
          ) : <div className={styles.empty}>まだ画像は選ばれていません。<strong>左側の本物のページを見て、編集したい写真を直接クリック</strong>してください。</div>}
          <div className={styles.overview}>
            <h3>ページ全体のどの高さ？</h3>
            <div className={styles.pageMap} aria-label="ページ内の画像位置の目印">
              {images.map(item => <button
                key={item.index}
                type="button"
                title={`画像${item.index}: ${item.alt}`}
                style={{top:`${Math.min(97,item.top)}%`}}
                className={selected?.index===item.index?styles.mapMarkSelected:styles.mapMark}
                onClick={() => jumpTo(item)}
                aria-label={`ページの上から約${item.top}%にある画像${item.index}を選ぶ`}
              />)}
              <span className={styles.mapTop}>ページ先頭</span><span className={styles.mapBottom}>ページ末尾</span>
            </div>
            <p className={styles.muted}>縦の図はページ全体。横棒が実際の画像の高さを表します。赤い棒が選んだ画像です。</p>
          </div>
          <div className={styles.status}>{status}</div>
        </aside>
      </div>
      <footer className={styles.footer}>この画面は同じプレビュードメイン内の実際のページを表示する、閲覧専用の試作品です。ページの変更は保存されません。</footer>
    </main>
  );
}
