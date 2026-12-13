import type { Framing } from "../../../home-hero";
import { workSeries } from "../../../work-series-data";

export const slotId = "home-hero";
export const series = workSeries.find(
  (item) => item.slug === "black-ground-botanical-works",
)!;
export const legacyKey = "/::" + slotId + "::" + series.heroImage;

export const draftKey = legacyKey + "::position-v2";
export const panLimit = 200;
export const clampOffset = (n: number) =>
  Math.max(-panLimit, Math.min(panLimit, Math.round(n * 10) / 10));

export const initial: Framing = {
  positionVersion: 2,
  fitPercent: 100,
  paddingColor: "#000000",
  offsetX: 0,
  offsetY: 0,
  ratio: "3 / 4",
  fit: "contain",
};
export type Settings = typeof initial;
export type SavedPhotoDraft = Settings & {
  key: string;
  file: Blob;
  name: string;
  savedAt: string;
  commit: string;
};
// ブラウザーのIndexedDBだけに保存する。Sanityや外部サーバーには通信しない。
const DRAFT_DATABASE = "masumi-shiohara-local-image-drafts";
const DRAFT_STORE = "visual-drafts";
function openDraftDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(
        new Error("このブラウザーはローカル下書き保存に対応していません。"),
      );
      return;
    }
    const request = indexedDB.open(DRAFT_DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(DRAFT_STORE)) {
        request.result.createObjectStore(DRAFT_STORE, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error("ブラウザーの保存領域を開けません。"));
    request.onblocked = () =>
      reject(new Error("保存領域が使用中です。別タブを閉じてください。"));
  });
}

export async function draftRequest<T>(
  mode: IDBTransactionMode,
  perform: (store: IDBObjectStore) => IDBRequest<T>,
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
      request.onsuccess = () => {
        result = request.result;
      };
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
  draftRequest<SavedPhotoDraft | undefined>("readonly", (store) =>
    store.get(key),
  );
