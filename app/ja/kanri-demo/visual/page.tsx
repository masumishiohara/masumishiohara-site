"use client";

import { type ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import styles from "./page.module.css";

type Page = { path: string; label: string; note: string };
type ImageItem = { index: number; alt: string; src: string; top: number; position: string };
type PhotoPreviewRecord = {
  image: HTMLImageElement;
  url: string;
  overlay: HTMLDivElement;
  fittedBox: HTMLDivElement;
  applyPosition: (size: number) => void;
  centerPosition: () => void;
  dispose: () => void;
};
const PAGES: Page[] = [
  { path: "/", label: "トップページ（英語）", note: "実際のトップページ全体を表示" },
  { path: "/ja", label: "日本語トップページ", note: "画像がない場合も、そのまま表示" },
  { path: "/ja/works", label: "日本語の作品掲載ページ", note: "Sanityから公開されている作品を表示" },
  { path: "/projects/growth-process", label: "成長プロセス", note: "掲載作品と額装部分を確認" },
  { path: "/projects/botanical-portraits", label: "ボタニカル作品", note: "プロジェクト内の配置を確認" },
];

const frameWidth = 1280;
const frameHeight = 900;

export default function VisualSelectorPage() {
  const [path, setPath] = useState("/");
  const [viewWidth, setViewWidth] = useState(850);
  const [images, setImages] = useState<ImageItem[]>([]);
  const [selected, setSelected] = useState<ImageItem | null>(null);
  const [status, setStatus] = useState("ページを読み込んでいます…");
  const [overview, setOverview] = useState(true);
  const [showFinal, setShowFinal] = useState(false);
  const [previewName, setPreviewName] = useState("");
  const [previewError, setPreviewError] = useState("");
  const [fitPercent, setFitPercent] = useState(100);
  const [paddingColor, setPaddingColor] = useState("#000000");
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const highlightedRef = useRef<HTMLImageElement | null>(null);
  const previewRef = useRef<PhotoPreviewRecord | null>(null);

  // 画面上に重ねた一時レイヤーだけを撤去。元の作品画像・サイトCSSには触れない。
  const restorePreview = useCallback(() => {
    const old = previewRef.current;
    if (old) {
      old.dispose();
      old.overlay.remove();
      URL.revokeObjectURL(old.url);
      previewRef.current = null;
    }
    setPreviewName("");
    setPreviewError("");
  }, []);

  // ページを移動した場合もローカル画像とイベントを解放する。
  useEffect(() => () => {
    const old = previewRef.current;
    if (old) {
      old.dispose();
      old.overlay.remove();
      URL.revokeObjectURL(old.url);
      previewRef.current = null;
    }
  }, []);

  useEffect(() => {
    const old = previewRef.current;
    if (old) {
      old.fittedBox.style.width = `${fitPercent}%`;
      old.fittedBox.style.height = `${fitPercent}%`;
      old.overlay.style.backgroundColor = paddingColor;
      old.applyPosition(fitPercent);
    }
  }, [fitPercent, paddingColor]);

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
    if (previewRef.current && previewRef.current.image !== img) restorePreview();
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
  }, [restorePreview]);

  const onFrameLoad = useCallback(() => {
    restorePreview();
    const frame = iframeRef.current;
    if (!frame) return;
    let doc: Document;
    try {
      if (!frame.contentDocument) throw new Error("unavailable");
      doc = frame.contentDocument;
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
      // 仮表示のドラッグハンドルは通常の画像選択として扱わない。
      if ((target as Element).closest("[data-local-fit-preview]")) return;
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
  }, [markImage, restorePreview]);

  // iframeの同一ページ表示を切り替えるときは選択をリセット。
  const switchPage = (next: string) => {
    restorePreview();
    setPath(next);
    setSelected(null);
    setImages([]);
    setStatus("ページを読み込んでいます…");
    highlightedRef.current = null;
    setShowFinal(false);
  };

  // 利用者が選んだ作品ファイルを、クリックした画像の位置へ一時表示する。
  const previewFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !selected) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
      setPreviewError("JPEG・PNG・WebP・AVIF形式の画像を選択してください。");
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setPreviewError("100MB以下の画像を選択してください。");
      return;
    }

    const node = iframeRef.current?.contentDocument?.querySelectorAll<HTMLImageElement>(
      "main img, header img, footer img"
    )[selected.index - 1];
    if (!node) {
      setPreviewError("選択した画像の位置を確認できません。もう一度選んでください。");
      return;
    }

    restorePreview();
    const doc = node.ownerDocument;
    const view = doc.defaultView;
    if (!view) {
      setPreviewError("ページ表示を確認できません。再読み込みしてお試しください。");
      return;
    }
    const url = URL.createObjectURL(file);
    const overlay = doc.createElement("div");
    overlay.setAttribute("data-local-fit-preview", "true");
    overlay.setAttribute("aria-label", "写真を縦横比を保って仮表示する領域");
    Object.assign(overlay.style, {
      position: "fixed",
      zIndex: "99999",
      boxSizing: "border-box",
      overflow: "hidden",
      cursor: "grab",
      touchAction: "none",
      userSelect: "none",
      backgroundColor: paddingColor,
      outline: "5px solid #ec3f2e",
      outlineOffset: "0px",
    });

    const fittedBox = doc.createElement("div");
    Object.assign(fittedBox.style, {
      position: "absolute",
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      width: "100%",
      height: "100%",
      boxSizing: "border-box",
      border: "none",
    });
    const photo = doc.createElement("img");
    photo.src = url;
    photo.alt = "仮差し替えする作品写真";
    photo.draggable = false;
    Object.assign(photo.style, {
      width: "100%",
      height: "100%",
      display: "block",
      objectFit: "contain",
      objectPosition: "center center",
      maxWidth: "none",
      maxHeight: "none",
      pointerEvents: "none",
      filter: "none",
      transform: "none",
      border: "none",
      boxShadow: "none",
    });
    fittedBox.appendChild(photo);

    const handle = doc.createElement("div");
    handle.textContent = "↘";
    handle.setAttribute("role", "slider");
    handle.setAttribute("aria-label", "写真の大きさをドラッグで調整");
    handle.setAttribute("aria-valuemin", "25");
    handle.setAttribute("aria-valuemax", "200");
    handle.setAttribute("aria-valuenow", "100");
    handle.tabIndex = 0;
    Object.assign(handle.style, {
      position: "absolute",
      right: "6px",
      bottom: "6px",
      width: "30px",
      height: "30px",
      display: "grid",
      placeItems: "center",
      border: "2px solid #333",
      borderRadius: "6px",
      background: "#fff",
      color: "#111",
      fontSize: "22px",
      fontWeight: "bold",
      lineHeight: "1",
      cursor: "nwse-resize",
      touchAction: "none",
      userSelect: "none",
      boxShadow: "0 2px 7px #0007",
    });
    overlay.appendChild(fittedBox);
    // サイズ調整ハンドルは固定枠に置き、写真を移動しても見失わないようにする。
    overlay.appendChild(handle);
    doc.body.appendChild(overlay);

    // 表示される写真そのものの大きさから、余白の中だけで動かせる範囲を計算する。
    // 枠・アスペクト比は変えず、写真の端が切れない範囲へ移動量を制限する。
    let offsetX = 0;
    let offsetY = 0;
    let currentPercent = 100;
    const applyPosition = (size: number) => {
      currentPercent = Math.max(25, Math.min(200, size));
      const rect = overlay.getBoundingClientRect();
      if (photo.naturalWidth > 0 && photo.naturalHeight > 0 && rect.width > 0 && rect.height > 0) {
        const boxWidth = rect.width * currentPercent / 100;
        const boxHeight = rect.height * currentPercent / 100;
        const imageScale = Math.min(boxWidth / photo.naturalWidth, boxHeight / photo.naturalHeight);
        const shownWidth = photo.naturalWidth * imageScale;
        const shownHeight = photo.naturalHeight * imageScale;
        // 100％を超えた場合は、はみ出した写真を枠内でパンできるようにする。
        // 枠より小さい場合は、余白の中だけで写真を移動できる。
        const maxX = Math.abs(rect.width - shownWidth) / 2;
        const maxY = Math.abs(rect.height - shownHeight) / 2;
        offsetX = Math.max(-maxX, Math.min(maxX, offsetX));
        offsetY = Math.max(-maxY, Math.min(maxY, offsetY));
      } else {
        offsetX = 0;
        offsetY = 0;
      }
      fittedBox.style.transform = `translate(-50%, -50%) translate(${offsetX}px, ${offsetY}px)`;
    };
    const centerPosition = () => {
      offsetX = 0;
      offsetY = 0;
      applyPosition(currentPercent);
    };
    const fitToOriginalPosition = () => {
      if (!node.isConnected) return;
      const rect = node.getBoundingClientRect();
      overlay.style.left = `${rect.left}px`;
      overlay.style.top = `${rect.top}px`;
      overlay.style.width = `${rect.width}px`;
      overlay.style.height = `${rect.height}px`;
      applyPosition(currentPercent);
    };
    photo.addEventListener("load", fitToOriginalPosition);
    fitToOriginalPosition();
    const observer = new ResizeObserver(fitToOriginalPosition);
    observer.observe(node);
    doc.addEventListener("scroll", fitToOriginalPosition, true);
    view.addEventListener("resize", fitToOriginalPosition);

    // 固定枠の右下ハンドルで25％～200％に変更。拡大時は枠外の部分だけ非表示。
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startPercent = 100;
    const onPointerDown = (pointer: PointerEvent) => {
      if (pointer.button !== 0) return;
      pointer.preventDefault();
      pointer.stopPropagation();
      dragging = true;
      startX = pointer.clientX;
      startY = pointer.clientY;
      startPercent = Number(handle.getAttribute("aria-valuenow") || "100");
      handle.setPointerCapture(pointer.pointerId);
    };
    const updatePercent = (value: number) => {
      const next = Math.max(25, Math.min(200, Math.round(value)));
      fittedBox.style.width = `${next}%`;
      fittedBox.style.height = `${next}%`;
      handle.setAttribute("aria-valuenow", String(next));
      applyPosition(next);
      setFitPercent(next);
    };
    const onPointerMove = (pointer: PointerEvent) => {
      if (!dragging) return;
      pointer.preventDefault();
      const rect = overlay.getBoundingClientRect();
      const delta = ((pointer.clientX - startX) / Math.max(1, rect.width) +
                     (pointer.clientY - startY) / Math.max(1, rect.height)) / 2;
      updatePercent(startPercent + delta * 200);
    };
    const onPointerUp = () => { dragging = false; };
    const onHandleKeyDown = (keyboard: KeyboardEvent) => {
      if (keyboard.key !== "ArrowLeft" && keyboard.key !== "ArrowDown" &&
          keyboard.key !== "ArrowRight" && keyboard.key !== "ArrowUp") return;
      keyboard.preventDefault();
      const direction = keyboard.key === "ArrowRight" || keyboard.key === "ArrowUp" ? 1 : -1;
      updatePercent(Number(handle.getAttribute("aria-valuenow") || "100") + direction * 5);
    };
    // 写真の上でドラッグすると位置を調整。100％超では見切れる部分をパンできる。
    let movingImage = false;
    let dragX = 0;
    let dragY = 0;
    let originalX = 0;
    let originalY = 0;
    const onMoveStart = (pointer: PointerEvent) => {
      if (pointer.button !== 0 || pointer.target === handle || handle.contains(pointer.target as Node)) return;
      pointer.preventDefault();
      pointer.stopPropagation();
      movingImage = true;
      dragX = pointer.clientX;
      dragY = pointer.clientY;
      originalX = offsetX;
      originalY = offsetY;
      overlay.style.cursor = "grabbing";
      overlay.setPointerCapture(pointer.pointerId);
    };
    const onMoveDrag = (pointer: PointerEvent) => {
      if (!movingImage) return;
      pointer.preventDefault();
      offsetX = originalX + pointer.clientX - dragX;
      offsetY = originalY + pointer.clientY - dragY;
      applyPosition(currentPercent);
    };
    const onMoveFinish = () => {
      movingImage = false;
      overlay.style.cursor = "grab";
    };
    overlay.addEventListener("pointerdown", onMoveStart);
    overlay.addEventListener("pointermove", onMoveDrag);
    overlay.addEventListener("pointerup", onMoveFinish);
    overlay.addEventListener("pointercancel", onMoveFinish);
    handle.addEventListener("pointerdown", onPointerDown);
    handle.addEventListener("pointermove", onPointerMove);
    handle.addEventListener("pointerup", onPointerUp);
    handle.addEventListener("pointercancel", onPointerUp);
    handle.addEventListener("keydown", onHandleKeyDown);

    previewRef.current = {
      image: node, url, overlay, fittedBox, applyPosition, centerPosition,
      dispose: () => {
        observer.disconnect();
        photo.removeEventListener("load", fitToOriginalPosition);
        overlay.removeEventListener("pointerdown", onMoveStart);
        overlay.removeEventListener("pointermove", onMoveDrag);
        overlay.removeEventListener("pointerup", onMoveFinish);
        overlay.removeEventListener("pointercancel", onMoveFinish);
        doc.removeEventListener("scroll", fitToOriginalPosition, true);
        view.removeEventListener("resize", fitToOriginalPosition);
        handle.removeEventListener("pointerdown", onPointerDown);
        handle.removeEventListener("pointermove", onPointerMove);
        handle.removeEventListener("pointerup", onPointerUp);
        handle.removeEventListener("pointercancel", onPointerUp);
        handle.removeEventListener("keydown", onHandleKeyDown);
      },
    };
    setFitPercent(100);
    setPreviewName(file.name);
    setStatus("仮表示中。固定枠の中で写真をドラッグして移動、右下の白いハンドルで25～200％に調整できます。保存・公開はしていません。");
    node.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const jumpTo = (item: ImageItem) => {
    const doc = iframeRef.current?.contentDocument;
    const node = doc?.querySelectorAll<HTMLImageElement>("main img, header img, footer img")[item.index - 1];
    if (!node) return;
    markImage(node, images);
    node.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const scale = overview ? Math.min(1, viewWidth / frameWidth) : 1;
  const displayedHeight = frameHeight * scale;

  return (
    <main className={styles.app}>
      <header className={styles.top}>
        <a href="/ja/kanri-demo" className={styles.back}>‹ 作品管理室に戻る</a>
        <div>
          <h1>実際のページを見て、変更場所を選ぶ</h1>
          <p>文字の名前だけではなく、ページ全体の中で選びます。</p>
        </div>
      </header>

      <div className={styles.warning}><strong>操作練習用です。</strong> 画像の場所を選び、写真を仮表示できます。本番サイトの画像変更・保存・公開は一切行いません。</div>

      <section className={styles.controls}>
        <label htmlFor="page-select">どのページを見ますか？</label>
        <select id="page-select" value={path} onChange={(event) => switchPage(event.target.value)}>
          {PAGES.map(page => <option value={page.path} key={page.path}>{page.label}</option>)}
        </select>
        <div className={styles.pager}>
          <button className={overview ? styles.active : styles.inactive} onClick={() => setOverview(true)}>ページを縮小して見る</button>
          <button className={!overview ? styles.active : styles.inactive} onClick={() => setOverview(false)}>大きく見る</button>
        </div>
      </section>

      <div className={styles.content}>
        <section className={styles.viewer}>
          <div className={styles.bar}>
            <div><strong>実際のページの表示</strong><span>{path}（プレビュー環境内）</span></div>
            <span className={styles.tag}>仮表示のみ・保存なし</span>
          </div>
          <p className={styles.instruction}>👇 左側のページ内をスクロールして全体を確認し、変更したい画像を直接クリックしてください。画像が赤枠で囲まれます。</p>
          <div className={styles.browserScroll} ref={wrapperRef}>
            <div className={styles.scaledPage} style={{height: displayedHeight, width: overview ? frameWidth * scale : frameWidth}}>
              <iframe
                key={path}
                ref={iframeRef}
                src={path}
                onLoad={onFrameLoad}
                title="公開ページ全体の配置を確認する（閲覧専用）"
                className={styles.realPage}
                style={{width: frameWidth, height: frameHeight, transform: `scale(${scale})`}}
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
              {showFinal && <div className={styles.final}><strong>確認画面（練習用）</strong><p>「{PAGES.find(page => page.path === path)?.label}」の {selected.position} にある、赤枠の画像が変更候補です。</p><p><strong>まだ画像変更・保存・公開は行っていません。</strong></p><button onClick={() => setShowFinal(false)}>確認を閉じる</button>
                <div style={{ marginTop: 16, borderTop: "1px solid #cbd9ce", paddingTop: 16 }}>
                  <strong>次の段階：作品写真を仮表示する</strong>
                  <p>パソコン内の本物の作品写真を選ぶと、左側の赤枠の位置に一時表示されます。</p>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    onChange={previewFile}
                    aria-label="仮表示する作品写真を選択"
                    style={{ display: "block", width: "100%", maxWidth: "100%", marginBottom: 10 }}
                  />
                  <p>JPEG・PNG・WebP・AVIFに対応（100MB以内）。外部への送信は行いません。</p>
                  {previewError && <p role="alert" style={{ color: "#b42318" }}>{previewError}</p>}
                  {previewName && <>
                    <p><strong>仮表示中：</strong>{previewName}</p>
                    <p><strong>写真をドラッグすると、固定枠の中で上下左右に移動できます。</strong> 右下の白い「↘」で25～200％に大きさを変更できます。100％を超えると枠からはみ出した部分は見えなくなりますが、元ファイルは切り抜きません。</p>
                    <button type="button" onClick={() => previewRef.current?.centerPosition()}>写真を中央に戻す</button>
                    <p>写真は初期状態で中央です。縮小したときは余白の範囲、拡大したときは枠から見切れる範囲で位置を動かせます。</p>
                    <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
                      <label htmlFor="artwork-fit-size"><strong>写真の大きさ：{fitPercent}%</strong></label>
                      <input
                        id="artwork-fit-size" type="range" min={25} max={200} step={1}
                        value={fitPercent} onChange={(e) => setFitPercent(Number(e.target.value))}
                        style={{ width: "100%", accentColor: "#355e42" }}
                      />
                      <button type="button" onClick={() => { setFitPercent(100); previewRef.current?.centerPosition(); }}>写真を100％・中央に戻す</button>
                      <label htmlFor="artwork-padding-color"><strong>上下・左右の余白の色</strong></label>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <input id="artwork-padding-color" type="color" value={paddingColor}
                          onChange={(e) => setPaddingColor(e.target.value)}
                          style={{ width: 58, height: 38, cursor: "pointer" }}
                        />
                        <span>{paddingColor.toUpperCase()}</span>
                        <button type="button" onClick={() => setPaddingColor("#000000")}>黒に戻す</button>
                      </div>
                      <p>写真の縦横比と外側の枠を維持します。100％以下でできる余白には選択した色を表示し、100％超では枠外にはみ出す部分を隠します。</p>
                    </div>
                    <button type="button" onClick={restorePreview}>元の作品写真に戻す</button>
                  </>}
                </div>
              </div>}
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
      <footer className={styles.footer}>この画面は試作品です。差し替え候補はブラウザー内だけで仮表示され、再読み込みで消えます。本番データは変更されません。</footer>
    </main>
  );
}
