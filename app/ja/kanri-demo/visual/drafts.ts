import { workSeries } from "../../../work-series-data";

export type EditTarget = {
  slotId: string;
  seriesSlug: string;
  sourcePage: string;
  sourceExpression: string;
  assetPath: string;
  label: string;
  verified: boolean;
};
export type ImageItem = {
  index: number; alt: string; src: string; top: number; position: string;
  target?: EditTarget;
};

// この管理画面がソースの参照先まで照合できる、明示的な編集スロットだけを扱う。
// DOM上の画像番号だけでは照合済みとは判定しない。
export function resolveEditTarget(pagePath: string, img: HTMLImageElement): EditTarget | undefined {
  if (img.ownerDocument.location.pathname !== pagePath) return;
  return verifyTarget(pagePath, img, location.origin);
}

// 比較画面の srcdoc は URL が about:srcdoc のため、取得元を明示して照合する。
export function verifyTarget(pagePath: string, img: HTMLImageElement, origin: string): EditTarget | undefined {
  const slotId = img.getAttribute("data-editor-slot") || "";
  const seriesSlug = img.getAttribute("data-editor-series") || "";
  const declaredAsset = img.getAttribute("data-editor-asset") || "";
  if (!slotId || !seriesSlug || !declaredAsset) return undefined;

  const series = workSeries.find((entry) => entry.slug === seriesSlug);
  if (!series) return undefined;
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
    if (url.origin === origin && url.href === img.src) actualAsset = url.pathname;
  } catch { /* 未解決の画像は照合不一致にする */ }

  return {
    slotId, seriesSlug, sourcePage, sourceExpression,
    assetPath: series.heroImage, label,
    verified: declaredAsset === series.heroImage && actualAsset === series.heroImage,
  };
}
export function sameTarget(a?: EditTarget, b?: EditTarget) {
  return !!a?.verified && !!b?.verified && a.slotId === b.slotId &&
    a.seriesSlug === b.seriesSlug && a.assetPath === b.assetPath &&
    a.sourcePage === b.sourcePage && a.sourceExpression === b.sourceExpression;
}

export const imageSelector = "main img, header img, footer img";

export type SavedPhotoDraft = {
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
// ブラウザーのIndexedDBだけに保存する。Sanityや外部サーバーには通信しない。
const DRAFT_DATABASE = "masumi-shiohara-local-image-drafts";
const DRAFT_STORE = "visual-drafts";
export const draftKey = (page: string, image: Pick<ImageItem, "index" | "src">) => page + "::" + image.index + "::" + image.src;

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

export async function draftRequest<T>(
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

export const readDraft = (key: string) =>
  draftRequest<SavedPhotoDraft | undefined>("readonly", (store) => store.get(key));

export async function pageDrafts(page: string) {
  const prefix = page + "::";
  return draftRequest<SavedPhotoDraft[]>("readonly", store =>
    store.getAll(IDBKeyRange.bound(prefix, prefix + "\uffff"))
  );
}

// 編集と比較で同じ移動範囲を使う。縮小時は余白内、拡大時は見切れた範囲内で移動する。
export function clampPosition(rect: DOMRect, photo: HTMLImageElement, percent: number, x: number, y: number) {
  if (!photo.naturalWidth || !photo.naturalHeight || !rect.width || !rect.height) return [0, 0];
  const scale = Math.min(rect.width / photo.naturalWidth, rect.height / photo.naturalHeight) * percent / 100;
  const maxX = Math.abs(rect.width - photo.naturalWidth * scale) / 2;
  const maxY = Math.abs(rect.height - photo.naturalHeight * scale) / 2;
  return [Math.max(-maxX, Math.min(maxX, x)), Math.max(-maxY, Math.min(maxY, y))];
}
