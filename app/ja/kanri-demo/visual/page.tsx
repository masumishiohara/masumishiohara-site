"use client";

import { type ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import styles from "./page.module.css";
import { workSeries } from "../../../work-series-data";

type Page = { path: string; label: string; note: string };
type EditTarget = {
  slotId: string;
  seriesSlug: string;
  sourcePage: string;
  sourceExpression: string;
  assetPath: string;
  label: string;
  verified: boolean;
};
type ImageItem = {
  index: number; alt: string; src: string; top: number; position: string;
  target?: EditTarget;
};

// この管理画面がソースの参照先まで照合できる、明示的な編集スロットだけを扱う。
// DOM上の画像番号だけでは照合済みとは判定しない。
function resolveEditTarget(pagePath: string, img: HTMLImageElement): EditTarget | undefined {
  const slotId = img.getAttribute("data-editor-slot") || "";
  const seriesSlug = img.getAttribute("data-editor-series") || "";
  const declaredAsset = img.getAttribute("data-editor-asset") || "";
  if (!slotId || !seriesSlug || !declaredAsset) return undefined;

  const series = workSeries.find((entry) => entry.slug === seriesSlug);
  if (!series || img.ownerDocument.location.pathname !== pagePath) return undefined;
  const slots = img.ownerDocument.querySelectorAll("[data-editor-slot]");
  if (Array.from(slots).filter(el => el.getAttribute("data-editor-slot") === slotId).length !== 1) return undefined;

  let sourcePage = "";
  let sourceExpression = "";
  let label = "";

  if (pagePath === "/") {
    sourcePage = "app/page.tsx";
    if (slotId === "home-hero" && seriesSlug === "black-ground-botanical-works") {
      sourceExpression = "primarySeries.heroImage";
      label = "英語トップページ・右側メイン作品";
    } else if (slotId === `home-series-${seriesSlug}` && workSeries.slice(0, 6).includes(series)) {
      sourceExpression = "featuredSeries.map(series => series.heroImage)";
      label = "英語トップページ・作品シリーズ一覧";
    } else if (slotId === "home-material-canvas" && seriesSlug === "canvas-botanical-studies") {
      sourceExpression = "canvasSeries.heroImage";
      label = "英語トップページ・素材紹介";
    } else if (slotId === "home-signature-vellum" && seriesSlug === "vellum-fruit-studies") {
      sourceExpression = "vellumSeries.heroImage";
      label = "英語トップページ・羊皮紙作品";
    }
  } else if (pagePath === "/projects/botanical-portraits" &&
             slotId === `works-index-series-${seriesSlug}`) {
    sourcePage = "app/projects/botanical-portraits/page.tsx";
    sourceExpression = "workSeries.map(series => series.heroImage)";
    label = "作品シリーズ一覧・該当カード";
  }

  if (!sourceExpression) return undefined;
  let actualAsset = "";
  try {
    const url = new URL(img.currentSrc || img.src, img.ownerDocument.baseURI);
    if (url.origin === location.origin && url.href === img.src) actualAsset = url.pathname;
  } catch { /* 未解決の画像は照合不一致にする */ }

  return {
    slotId, seriesSlug, sourcePage, sourceExpression,
    assetPath: series.heroImage, label,
    verified: declaredAsset === series.heroImage && actualAsset === series.heroImage,
  };
}
function sameTarget(a?: EditTarget, b?: EditTarget) {
  return !!a?.verified && !!b?.verified && a.slotId === b.slotId &&
    a.seriesSlug === b.seriesSlug && a.assetPath === b.assetPath &&
    a.sourcePage === b.sourcePage && a.sourceExpression === b.sourceExpression;
}

const imageSelector = "main img, header img, footer img";

type SavedPhotoDraft = {
  key: string;
  file: Blob;
  name: string;
  fitPercent: number;
  paddingColor: string;
  offsetX: number;
  offsetY: number;
  savedAt: string;
  // 新しい下書きではソース上の位置も記録。旧下書きには存在しなくても復元可能。
  sourceTarget?: EditTarget;
};
type PhotoPreviewRecord = {
  image: HTMLImageElement;
  url: string;
  file: Blob;
  name: string;
  overlay: HTMLDivElement;
  fittedBox: HTMLDivElement;
  applyPosition: (size: number) => void;
  centerPosition: () => void;
  getOffsets: () => { offsetX: number; offsetY: number };
  dispose: () => void;
};

// ブラウザーのIndexedDBだけに保存する。Sanityや外部サーバーには通信しない。
const DRAFT_DATABASE = "masumi-shiohara-local-image-drafts";
const DRAFT_STORE = "visual-drafts";
const draftKey = (page: string, image: ImageItem) => page + "::" + image.index + "::" + image.src;

function openDraftDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("このブラウザーはローカル下書き保存に対応していません。"));
      return;
    }
    const request = indexedDB.open(DRAFT_DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(DRAFT_STORE)) {
        request.result.createObjectStore(DRAFT_STORE, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("ブラウザーの保存領域を開けません。"));
    request.onblocked = () => reject(new Error("保存領域が使用中です。別タブを閉じてください。"));
  });
}

async function draftRequest<T>(
  mode: IDBTransactionMode,
  perform: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDraftDatabase();
  return new Promise<T>((resolve, reject) => {
    let result: T;
    let finished = false;
    const fail = (reason: unknown) => {
      if (finished) return;
      finished = true;
      db.close();
      reject(reason || new Error("ローカル下書きの処理に失敗しました。"));
    };
    try {
      const tx = db.transaction(DRAFT_STORE, mode);
      const request = perform(tx.objectStore(DRAFT_STORE));
      request.onsuccess = () => { result = request.result; };
      tx.oncomplete = () => {
        if (finished) return;
        finished = true;
        db.close();
        resolve(result);
      };
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error);
      request.onerror = () => fail(request.error);
    } catch (error) {
      fail(error);
    }
  });
}

const readDraft = (key: string) =>
  draftRequest<SavedPhotoDraft | undefined>("readonly", (store) => store.get(key));
// 別タブで更新された下書きを古い情報で上書きしない。照合と更新は同じトランザクション内で行う。
async function updateDraft(key: string, expectedDate: string | undefined, target: EditTarget,
                           stillSelected: () => boolean, replacement?: SavedPhotoDraft) {
  let result: SavedPhotoDraft | undefined;
  await draftRequest<SavedPhotoDraft | undefined>("readwrite", store => {
    const request = store.get(key);
    request.addEventListener("success", () => {
      const old: SavedPhotoDraft | undefined = request.result;
      if (!stillSelected() || old?.savedAt !== expectedDate ||
          (old?.sourceTarget && !sameTarget(old.sourceTarget, target))) return;
      const base = replacement ?? old;
      if (!base) return;
      result = { ...base, sourceTarget: target };
      store.put(result);
    });
    return request;
  });
  if (!result) throw new Error("掲載場所または下書きが変わりました。もう一度画像を選んでください。");
  return result;
}
const removeDraft = (key: string) =>
  draftRequest<undefined>("readwrite", (store) => store.delete(key));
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
  const [viewWidth, setViewWidth] = useState(0);
  const [offsets, setOffsets] = useState({ x: 0, y: 0 });
  const [photoReady, setPhotoReady] = useState(false);
  const [images, setImages] = useState<ImageItem[]>([]);
  const [selected, setSelected] = useState<ImageItem | null>(null);
  const [status, setStatus] = useState("ページを読み込んでいます…");
  const [overview, setOverview] = useState(true);
  const [previewName, setPreviewName] = useState("");
  const [previewError, setPreviewError] = useState("");
  const [fitPercent, setFitPercent] = useState(100);
  const [paddingColor, setPaddingColor] = useState("#000000");
  const [savedDraftInfo, setSavedDraftInfo] = useState<{
    name: string; savedAt: string; sourceTarget?: EditTarget;
  } | null>(null);
  const [draftMessage, setDraftMessage] = useState("");
  const [draftBusy, setDraftBusy] = useState(false);
  // 保存前は緑、保存後は青。「保存後に編集した」状態も明確に区別する。
  const [draftSaved, setDraftSaved] = useState(false);
  const editRevisionRef = useRef(0);
  const markDraftChanged = () => {
    editRevisionRef.current += 1;
    setDraftSaved(false);
    setDraftMessage("");
  };
  const selectedKeyRef = useRef("");
  const selectedTargetRef = useRef<EditTarget>();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const highlightedRef = useRef<HTMLImageElement | null>(null);
  const previewRef = useRef<PhotoPreviewRecord | null>(null);
  selectedTargetRef.current = selected?.target;
  selectedKeyRef.current = selected ? draftKey(path, selected) : "";

  // 画像を選んだら、その場所に保存済みの下書きがあるかだけを調べる。
  // 保存写真は明示的に「下書きを復元する」を押すまで表示しない。
  useEffect(() => {
    let active = true;
    const key = selected ? draftKey(path, selected) : "";
    setSavedDraftInfo(null);
    setDraftMessage("");
    if (!key) return;
    readDraft(key)
      .then((draft) => {
        if (active && draft) setSavedDraftInfo({
          name: draft.name, savedAt: draft.savedAt, sourceTarget: draft.sourceTarget,
        });
      })
      .catch((error) => {
        if (active) setDraftMessage("このブラウザーの下書き保存を確認できません：" + String(error));
      });
    return () => { active = false; };
  }, [path, selected?.index, selected?.src]);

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
    setPhotoReady(false);
    setDraftMessage("");
    setPreviewError("");
    setDraftSaved(false);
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
    const measure = () => setViewWidth(Math.max(1, element.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const clearHighlight = useCallback(() => {
    const node = highlightedRef.current;
    if (!node) return;
    node.style.removeProperty("outline");
    node.style.removeProperty("outline-offset");
    highlightedRef.current = null;
  }, []);

  const markImage = useCallback((img: HTMLImageElement, items: ImageItem[]) => {
    if (previewRef.current && previewRef.current.image !== img) restorePreview();
    clearHighlight();
    const nodes = img.ownerDocument.querySelectorAll(imageSelector);
    const item = items[Array.from(nodes).indexOf(img)];
    if (!item) return;
    img.style.setProperty("outline", "5px solid #ec3f2e", "important");
    img.style.setProperty("outline-offset", "-5px", "important");
    highlightedRef.current = img;
    setSelected(item);
    const panel = wrapperRef.current?.closest("section");
    panel?.scrollIntoView({ block: "start" });
  }, [clearHighlight, restorePreview]);

  const cleanupFrame = useRef<(() => void) | undefined>();
  useEffect(() => () => cleanupFrame.current?.(), [path]);
  const onFrameLoad = useCallback(() => {
    cleanupFrame.current?.();
    highlightedRef.current = null;
    setSelected(null);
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
      const list = Array.from(doc.querySelectorAll<HTMLImageElement>(imageSelector));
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
          target: resolveEditTarget(path, img),
        };
      });
      setImages(data);
      setStatus(data.length ? "実際のページを表示しています。赤枠にしたい画像を、ページ上でクリックしてください。" : "このページにはクリックできる画像がありません。ほかのページを選んでください。");
      return data;
    };

    updateImages();
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!target || !(target as Element).closest) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      // 仮表示のドラッグハンドルは通常の画像選択として扱わない。
      if ((target as Element).closest("[data-local-fit-preview]")) return;
      const image = (target as Element).closest(imageSelector);
      if (image && image.tagName.toLowerCase() === "img") {
        markImage(image as HTMLImageElement, updateImages());
      }
    };
    const onSubmit = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation(); };
    doc.addEventListener("click", onClick, true);
    doc.addEventListener("submit", onSubmit, true);

    // 選択とページレイアウトの照合だけ。ページ内の動作や投稿は行いません。
    const imageObserver = new MutationObserver(() => {
      const latest = updateImages();
      // 見た目が動いた場合にも選択情報がずれないようにする。
      const node = highlightedRef.current;
      if (!node) return;
      const item = latest[Array.from(doc.querySelectorAll(imageSelector)).indexOf(node)];
      const previous = selectedTargetRef.current;
      if (!item || draftKey(path, item) !== selectedKeyRef.current ||
          ((previous?.verified || item.target?.verified) && !sameTarget(previous, item.target))) {
        restorePreview();
        setSelected(null);
        clearHighlight();
        setStatus("掲載情報が変わりました。画像をもう一度選んでください。");
      } else {
        setSelected(item);
      }
    });
    imageObserver.observe(doc.body, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: ["src", "srcset", "data-editor-slot", "data-editor-series", "data-editor-asset"],
    });
    cleanupFrame.current = () => {
      doc.removeEventListener("click", onClick, true);
      doc.removeEventListener("submit", onSubmit, true);
      imageObserver.disconnect();
    };
  }, [clearHighlight, markImage, restorePreview, path]);

  // iframeの同一ページ表示を切り替えるときは選択をリセット。
  const switchPage = (next: string) => {
    restorePreview();
    cleanupFrame.current?.();
    setPath(next);
    setSelected(null);
    setImages([]);
    setStatus("ページを読み込んでいます…");
    highlightedRef.current = null;
  };

  const currentNode = () => {
    if (!selected || selectedKeyRef.current !== draftKey(path, selected)) return;
    const node = iframeRef.current?.contentDocument?.querySelectorAll<HTMLImageElement>(imageSelector)[selected.index - 1];
    if (!node || node !== highlightedRef.current || (node.currentSrc || node.src) !== selected.src) return;
    if (selected.target?.verified && !sameTarget(selected.target, resolveEditTarget(path, node))) return;
    return node;
  };

  const showLocalPreview = (file: Blob, name: string, saved?: SavedPhotoDraft) => {
    const node = currentNode();
    if (!node) {
      setPreviewError("選択した画像の位置を確認できません。もう一度選んでください。");
      return;
    }

    restorePreview();
    const initialSize = Math.max(25, Math.min(200, saved?.fitPercent ?? 100));
    const initialColor = saved?.paddingColor && /^#[0-9a-fA-F]{6}$/.test(saved.paddingColor)
      ? saved.paddingColor : paddingColor;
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
      backgroundColor: initialColor,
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
    const arrow = doc.createElement("span");
    Object.assign(arrow.style, {
      width: "17px", height: "17px", borderRight: "3px solid", borderBottom: "3px solid",
      pointerEvents: "none",
    });
    const shaft = doc.createElement("span");
    Object.assign(shaft.style, {
      position: "absolute", width: "22px", height: "3px", background: "currentColor",
      transform: "rotate(45deg)", pointerEvents: "none",
    });
    handle.append(arrow, shaft);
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
      width: "42px",
      height: "42px",
      display: "grid",
      placeItems: "center",
      border: "2px solid #333",
      borderRadius: "6px",
      background: "#fff",
      color: "#111",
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
    let currentPercent = initialSize;
    let savedPositionPending = Boolean(saved);
    const applyPosition = (size: number) => {
      currentPercent = Math.max(25, Math.min(200, size));
      handle.setAttribute("aria-valuenow", String(currentPercent));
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
      const x = Math.round(offsetX / Math.max(1, rect.width) * 1000) / 10;
      const y = Math.round(offsetY / Math.max(1, rect.height) * 1000) / 10;
      setOffsets(prev => prev.x === x && prev.y === y ? prev : { x, y });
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
      if (savedPositionPending && photo.naturalWidth > 0 && photo.naturalHeight > 0) {
        offsetX = (saved?.offsetX ?? 0) * rect.width;
        offsetY = (saved?.offsetY ?? 0) * rect.height;
        savedPositionPending = false;
      }
      applyPosition(currentPercent);
    };
    const onPhotoLoad = () => {
      fitToOriginalPosition();
      setPhotoReady(true);
    };
    const onPhotoError = () => {
      restorePreview();
      setPreviewError("写真を読み込めません。別のファイルを選んでください。");
    };
    photo.addEventListener("load", onPhotoLoad);
    photo.addEventListener("error", onPhotoError);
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
      if (pointer.button !== 0 || !pointer.isPrimary || !photo.naturalWidth) return;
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
      markDraftChanged();
    };
    const onPointerMove = (pointer: PointerEvent) => {
      if (!dragging || !pointer.isPrimary) return;
      pointer.preventDefault();
      const rect = overlay.getBoundingClientRect();
      const delta = ((pointer.clientX - startX) / Math.max(1, rect.width) +
                     (pointer.clientY - startY) / Math.max(1, rect.height)) / 2;
      updatePercent(startPercent + delta * 200);
    };
    const onPointerUp = () => { dragging = false; };
    const onHandleKeyDown = (keyboard: KeyboardEvent) => {
      if (!photo.naturalWidth) return;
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
      if (pointer.button !== 0 || !pointer.isPrimary || !photo.naturalWidth || pointer.target === handle || handle.contains(pointer.target as Node)) return;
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
      if (!movingImage || !pointer.isPrimary) return;
      pointer.preventDefault();
      offsetX = originalX + pointer.clientX - dragX;
      offsetY = originalY + pointer.clientY - dragY;
      applyPosition(currentPercent);
      markDraftChanged();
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
      image: node, url, file, name, overlay, fittedBox, applyPosition, centerPosition,
      getOffsets: () => {
        const rect = overlay.getBoundingClientRect();
        return {
          offsetX: offsetX / Math.max(1, rect.width),
          offsetY: offsetY / Math.max(1, rect.height),
        };
      },
      dispose: () => {
        observer.disconnect();
        photo.removeEventListener("load", onPhotoLoad);
        photo.removeEventListener("error", onPhotoError);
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
    fittedBox.style.width = `${initialSize}%`;
    fittedBox.style.height = `${initialSize}%`;
    handle.setAttribute("aria-valuenow", String(initialSize));
    applyPosition(initialSize);
    setFitPercent(initialSize);
    setPaddingColor(initialColor);
    setPreviewName(name);
    setDraftSaved(Boolean(saved));
    setDraftMessage(saved ? "保存済みの下書きを復元しました。まだ公開されていません。" : "");

    node.scrollIntoView({ behavior: "smooth", block: "center" });
  };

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
    showLocalPreview(file, file.name);
  };

  const saveLocalDraft = async () => {
    const current = previewRef.current;
    if (!selected?.target?.verified || !current || draftBusy || !photoReady) return;
    const target = selected.target;
    const key = draftKey(path, selected);
    const offsets = current.getOffsets();
    const revisionAtSave = editRevisionRef.current;
    const item: SavedPhotoDraft = {
      key, file: current.file, name: current.name, fitPercent, paddingColor,
      ...offsets, savedAt: new Date().toISOString(),
      sourceTarget: selected.target?.verified ? selected.target : undefined,
    };
    setDraftBusy(true);
    setDraftMessage("このブラウザーに下書きを保存しています…");
    try {
      await updateDraft(key, savedDraftInfo?.savedAt, target, () => currentNode() === current.image, item);
      if (selectedKeyRef.current === key) {
        setSavedDraftInfo({
          name: item.name, savedAt: item.savedAt, sourceTarget: item.sourceTarget,
        });
        if (editRevisionRef.current === revisionAtSave && previewRef.current === current) {
          setDraftSaved(true);
          setDraftMessage("保存しました。このブラウザーで同じ画像を選ぶと復元できます。");
        } else {
          setDraftSaved(false);
          setDraftMessage("保存中にさらに変更がありました。現在の調整は再保存してください。");
        }
      }
    } catch (error) {
      setDraftMessage("下書きを保存できませんでした：" + String(error));
    } finally { setDraftBusy(false); }
  };

  const loadLocalDraft = async () => {
    if (!selected || draftBusy) return;
    const key = draftKey(path, selected);
    setDraftBusy(true);
    setDraftMessage("保存した作品を読み込んでいます…");
    try {
      const saved = await readDraft(key);
      if (selectedKeyRef.current !== key) return;
      if (!saved) {
        setSavedDraftInfo(null);
        setDraftMessage("この位置に保存された下書きが見つかりません。");
        return;
      }
      if (!currentNode() || !selected.target?.verified ||
          (saved.sourceTarget && !sameTarget(selected.target, saved.sourceTarget))) {
        setDraftMessage("掲載場所を照合できないため復元を停止しました。");
        return;
      }
      showLocalPreview(saved.file, saved.name, saved);
    } catch (error) {
      setDraftMessage("下書きを復元できませんでした：" + String(error));
    } finally { setDraftBusy(false); }
  };

  // 旧形式の下書きに、確認済みの編集箇所だけを後から記録する。
  // 写真データ・拡大率・余白色・位置・保存日時は一切書き換えない。
  const bindSavedDraftToSource = async () => {
    if (!selected?.target?.verified || draftBusy) return;
    const target = selected.target;
    const key = draftKey(path, selected);
    setDraftBusy(true);
    setDraftMessage("下書きの編集箇所を照合しています…");
    try {
      const confirmed = await updateDraft(key, savedDraftInfo?.savedAt, target, () => !!currentNode());
      if (selectedKeyRef.current === key) {
        setSavedDraftInfo({
          name: confirmed.name,
          savedAt: confirmed.savedAt,
          sourceTarget: confirmed.sourceTarget,
        });
        setDraftMessage("✓ 下書きと編集箇所 " + target.slotId +
          " を紐付けて保存しました。写真と調整値は変更していません。");
      }
    } catch (error) {
      if (selectedKeyRef.current === key) setDraftMessage("編集箇所IDを保存できませんでした：" + String(error));
    } finally {
      setDraftBusy(false);
    }
  };

  const deleteLocalDraft = async () => {
    if (!selected || draftBusy || !currentNode() || !canSave) return;
    if (!window.confirm("この画像のブラウザー保存済み下書きを削除しますか？本番サイトは変更されません。")) return;
    const key = draftKey(path, selected);
    setDraftBusy(true);
    try {
      await removeDraft(key);
      if (selectedKeyRef.current === key) {
        setSavedDraftInfo(null);
        setDraftSaved(false);
        setDraftMessage("保存済み下書きを削除しました。画面で仮表示中の写真はそのままです。");
      }
    } catch (error) {
      setDraftMessage("下書きを削除できませんでした：" + String(error));
    } finally { setDraftBusy(false); }
  };

  const jumpTo = (item: ImageItem) => {
    const doc = iframeRef.current?.contentDocument;
    const node = doc?.querySelectorAll<HTMLImageElement>(imageSelector)[item.index - 1];
    if (!node || (node.currentSrc || node.src) !== item.src) return;
    if (item.target?.verified && !sameTarget(item.target, resolveEditTarget(path, node))) return;
    markImage(node, images);
    node.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const scale = overview ? Math.min(1, viewWidth / frameWidth) : 1;
  const displayedHeight = frameHeight * scale;
  const conflict = !!savedDraftInfo?.sourceTarget && !sameTarget(savedDraftInfo.sourceTarget, selected?.target);
  const canSave = selected?.target?.verified && !conflict;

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
            <span className={styles.tag}>本番への反映なし</span>
          </div>
          <p className={styles.instruction}>{previewName ? "赤枠の中で写真をドラッグして位置を調整してください。" : "ページ内をスクロールして、変更したい画像を押してください。"}</p>
          <div className={styles.browserScroll} ref={wrapperRef}>
            <div className={styles.scaledPage} style={{height: displayedHeight, width: overview ? frameWidth * scale : frameWidth}}>
              {viewWidth > 0 && <iframe
                key={path}
                ref={iframeRef}
                src={path}
                onLoad={onFrameLoad}
                title="公開ページ全体の配置を確認する（閲覧専用）"
                className={styles.realPage}
                style={{width: frameWidth, height: frameHeight, transform: `scale(${scale})`}}
              />}
            </div>
          </div>
        </section>

        <aside className={styles.sidebar}>
          <h2>{selected ? "選択した作品" : "作品を選ぶ"}</h2>
          {selected ? (
            <>
              <div className={styles.selection}>
                <strong>{selected.target?.label || selected.alt}</strong>
                <span>{selected.position} ・ 画像 {selected.index} / {images.length}</span>
                <strong>{selected.target?.verified ? `✓ 照合済み　${selected.target.slotId}` : "掲載元未確認 ・ 仮表示のみ"}</strong>
                <div>元画像　{selected.target?.verified ? selected.target.assetPath : selected.src}</div>
                {previewName && <>
                  <strong>仮表示　{previewName}</strong>
                  <div>倍率 {fitPercent}%　余白 {paddingColor.toUpperCase()}</div>
                  <div>中央から　横 {offsets.x}%　縦 {offsets.y}%</div>
                </>}
              </div>
              <details className={styles.source}>
                <summary>元の作品と参照先を確認</summary>
                <div className={styles.thumb}><img src={selected.src} alt={selected.alt}/></div>
                <p>{selected.alt}</p>
                {selected.target?.verified && <>
                  <p>{selected.target.sourcePage}</p>
                  <code>{selected.target.sourceExpression}</code>
                  <p>app/work-series-data.ts</p>
                  <code>{`public${selected.target.assetPath}`}</code>
                </>}
              </details>
              <div className={styles.final}>
                <div>
                  <label className={styles.chooseFile}>
                    {previewName ? "別の写真を選ぶ" : "仮表示する作品写真を選ぶ"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      disabled={draftBusy}
                      onChange={previewFile}
                      aria-label="仮表示する作品写真を選択"
                      className={styles.fileInput}
                    />
                  </label>
                  <p>JPEG・PNG・WebP・AVIFに対応（100MB以内）。外部への送信は行いません。</p>
                  {previewError && <p role="alert" style={{ color: "#b42318" }}>{previewError}</p>}
                  {previewName && <>
                    <button type="button" onClick={() => { previewRef.current?.centerPosition(); markDraftChanged(); }}>写真を中央に戻す</button>
                    <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
                      <label htmlFor="artwork-fit-size"><strong>写真の大きさ：{fitPercent}%</strong></label>
                      <input
                        id="artwork-fit-size" type="range" min={25} max={200} step={1}
                        value={fitPercent} onChange={(e) => { setFitPercent(Number(e.target.value)); markDraftChanged(); }}
                        style={{ width: "100%", accentColor: "#355e42" }}
                      />
                      <button type="button" onClick={() => { setFitPercent(100); previewRef.current?.centerPosition(); markDraftChanged(); }}>写真を100％・中央に戻す</button>
                      <label htmlFor="artwork-padding-color"><strong>上下・左右の余白の色</strong></label>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <input id="artwork-padding-color" type="color" value={paddingColor}
                          onChange={(e) => { setPaddingColor(e.target.value); markDraftChanged(); }}
                          style={{ width: 58, height: 38, cursor: "pointer" }}
                        />
                        <span>{paddingColor.toUpperCase()}</span>
                        <button type="button" onClick={() => { setPaddingColor("#000000"); markDraftChanged(); }}>黒に戻す</button>
                      </div>
                      <p>右下の「↘」でも倍率を変えられます。枠からはみ出す部分は非表示になります。</p>
                    </div>
                    <button type="button" onClick={restorePreview}>元の作品写真に戻す（保存済み下書きは残る）</button>
                    {canSave && <div style={{ borderTop: "1px solid #b5c9b8", marginTop: 12, paddingTop: 12 }}>
                      <strong>この画像の下書きを保存</strong>
                      <p>写真・大きさ・位置・余白の色を、この端末のブラウザーに保存します。</p>
                      <button
                        type="button"
                        onClick={saveLocalDraft}
                        disabled={draftBusy || draftSaved || !photoReady}
                        aria-label={draftSaved ? "下書き保存済み" : "現在の調整を下書き保存"}
                        style={{
                          backgroundColor: draftSaved ? "#205493" : "#236c45",
                          border: draftSaved ? "2px solid #17416e" : "2px solid #175331",
                          color: "#ffffff",
                          fontWeight: 700,
                          fontSize: 14,
                          padding: "10px 14px",
                          borderRadius: 7,
                          minHeight: 46,
                          width: "100%",
                          opacity: 1,
                          cursor: draftBusy || draftSaved ? "default" : "pointer",
                        }}
                      >
                        {draftBusy ? "保存中…" : draftSaved ? "✓ 保存済み" :
                          savedDraftInfo ? "変更あり・再保存" : "現在の調整を下書き保存"}
                      </button>
                      <p aria-live="polite" style={{
                        color: draftSaved ? "#205493" : "#236c45",
                        fontWeight: 700, marginTop: 8
                      }}>
                        {draftSaved ? "青＝保存完了。再調整すると緑に戻ります。" :
                          "緑＝未保存。調整が決まったら押してください。"}
                      </p>
                    </div>}
                  </>}
                  {savedDraftInfo && <div style={{ borderTop: "1px solid #b5c9b8", marginTop: 14, paddingTop: 12 }}>
                    <strong>保存済み下書きがあります</strong>
                    <p>{savedDraftInfo.name}</p>
                    {selected.target?.verified && <p>現在選択している編集箇所：{selected.target.slotId}</p>}
                    {savedDraftInfo.sourceTarget ? (
                      <p style={{
                        fontWeight: 700,
                        color: !conflict
                          ? "#205493" : "#a32b25"
                      }}>
                        {!conflict
                          ? "✓ 下書きに編集箇所IDを保存済み：" + savedDraftInfo.sourceTarget.slotId
                          : "注意：下書きの編集箇所IDと現在の場所が一致しません"}
                      </p>
                    ) : (
                      <>
                        <p style={{ color: "#8b5520", fontWeight: 700 }}>
                          この下書きは旧形式で、編集箇所IDが未登録です。
                        </p>
                        {selected.target?.verified && <button
                          type="button" disabled={draftBusy} onClick={bindSavedDraftToSource}
                          style={{ background: "#28553c", color: "#fff", fontWeight: 700,
                            border: "1px solid #28553c", borderRadius: 7, padding: "9px 12px",
                            marginBottom: 10 }}>
                          編集箇所IDを下書きに記録
                        </button>}
                        <p>写真・拡大率・位置・余白色は変えず、確認済みの掲載場所だけを保存します。</p>
                      </>
                    )}
                    <p>保存日時：{new Date(savedDraftInfo.savedAt).toLocaleString("ja-JP")}</p>
                    <button type="button" disabled={draftBusy || !canSave} onClick={loadLocalDraft}>保存した下書きを復元</button>
                    <button type="button" disabled={draftBusy || !canSave} onClick={deleteLocalDraft}
                      style={{ marginLeft: 6 }}>保存済み下書きを削除</button>
                  </div>}
                  {draftMessage && <p role="status" style={{ marginTop: 10, overflowWrap: "anywhere" }}>{draftMessage}</p>}
                </div>
              </div>
            </>
          ) : <div className={styles.empty}>まだ画像は選ばれていません。<strong>ページ内の写真を選択</strong>してください。</div>}
          <div className={styles.overview}>
            <h3>ページ全体のどの高さ？</h3>
            <div className={styles.pageMap} aria-label="ページ内の画像位置の目印">
              {images.map(item => {
                const row = images.filter(other => other.top === item.top);
                const width = 62 / row.length;
                return <button
                  key={item.index}
                  type="button"
                  title={`画像${item.index}: ${item.alt}`}
                  style={{ top: `${Math.min(97, item.top)}%`, left: `${35 + row.indexOf(item) * width}%`,
                    width: `${width - 1}%`, minWidth: 0 }}
                  className={selected?.index===item.index?styles.mapMarkSelected:styles.mapMark}
                  onClick={() => jumpTo(item)}
                  aria-label={`ページの上から約${item.top}%にある画像${item.index}を選ぶ`}
                />;
              })}
              <span className={styles.mapTop}>ページ先頭</span><span className={styles.mapBottom}>ページ末尾</span>
            </div>
            <p className={styles.muted}>縦の図はページ全体。横棒が実際の画像の高さを表します。赤い棒が選んだ画像です。</p>
          </div>
          <div className={styles.status}>{status}</div>
        </aside>
      </div>
      <footer className={styles.footer}>この画面は試作品です。調整中の内容は再読み込みで消えますが、「下書き保存」した作品写真・位置・大きさ・余白色はこのブラウザー内に残ります。ブラウザーの保存データを消去すると下書きも消えます。本番データは変更されません。</footer>
    </main>
  );
}
