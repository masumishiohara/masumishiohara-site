import type { EditorState } from "./model";

const DATABASE = "masumi-shiohara-bulk-drafts";
const STORE = "snapshots";
const VERSION = 1;
const CURRENT = "current";
const MAX_BACKUPS = 5;

type Snapshot = { id: string; state: EditorState; savedAt: string };

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DATABASE, VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onerror = () => reject(req.error ?? Error("下書きの保存領域を開けません。"));
    req.onblocked = () => reject(Error("下書きが他のタブで使用中です。"));
    req.onsuccess = () => resolve(req.result);
  });
}

async function withDatabase<T>(fn: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await openDatabase();
  try { return await fn(db); }
  finally { db.close(); }
}

export async function loadSnapshot(): Promise<Snapshot | undefined> {
  return withDatabase((db) => new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).get(CURRENT);
    req.onsuccess = () => {
      const snap = req.result as Snapshot | undefined;
      if (snap && snap.state?.version !== 1) reject(Error("対応していない下書き形式です。"));
      else resolve(snap);
    };
    req.onerror = () => reject(req.error ?? Error("下書きを読み込めません。"));
  }));
}

// One IndexedDB transaction either commits both the new snapshot and its
// previous revision, or neither. No mutation of any remote/public dataset.
export async function saveSnapshot(state: EditorState): Promise<string> {
  if (state.version !== 1) throw Error("下書きの形式を確認できません。");
  const savedAt = new Date().toISOString();
  return withDatabase((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const read = store.get(CURRENT);
    read.onsuccess = () => {
      const prior = read.result as Snapshot | undefined;
      if (prior) {
        store.put({
          ...prior, id: "history-" + savedAt + "-" + crypto.randomUUID(),
        } satisfies Snapshot);
      }
      store.put({ id: CURRENT, state, savedAt } satisfies Snapshot);
      // Retain just the five newest revisions. Do not delete current.
      const keys = store.getAllKeys();
      keys.onsuccess = () => {
        const history = (keys.result as string[])
          .filter((key) => key.startsWith("history-")).sort().reverse();
        for (const old of history.slice(MAX_BACKUPS)) store.delete(old);
      };
    };
    tx.oncomplete = () => resolve(savedAt);
    tx.onerror = () => reject(tx.error ?? Error("下書き保存に失敗しました。"));
    tx.onabort = () => reject(tx.error ?? Error("保存処理が中断されました。"));
  }));
}

export async function restorePrevious(): Promise<Snapshot> {
  return withDatabase((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const list = store.getAllKeys();
    let restored: Snapshot | undefined;
    list.onsuccess = () => {
      const last = (list.result as string[]).filter((key) =>
        key.startsWith("history-")).sort().pop();
      if (!last) { tx.abort(); return; }
      const get = store.get(last);
      get.onsuccess = () => {
        restored = get.result as Snapshot;
        store.put({ ...restored, id: CURRENT });
        store.delete(last);
      };
    };
    tx.oncomplete = () => restored ? resolve(restored) : reject(Error("復元できませんでした。"));
    tx.onabort = () => reject(Error("復元できる履歴がありません。"));
    tx.onerror = () => reject(tx.error ?? Error("復元処理に失敗しました。"));
  }));
}

export async function validateUpload(file: File) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) ||
      file.size <= 0 || file.size > 32 * 1024 * 1024) {
    throw Error(file.name + ": 32MB以内のJPEG・PNG・WebPのみ登録できます。");
  }
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
  const webp = String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (!(file.type === "image/jpeg" && jpeg ||
        file.type === "image/png" && png ||
        file.type === "image/webp" && webp)) {
    throw Error(file.name + ": 画像形式とファイル内容が一致しません。");
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (img.naturalWidth < 1 || img.naturalHeight < 1) throw Error("画像が空です。");
  } catch {
    throw Error(file.name + ": 画像を読み込めません。");
  } finally {
    URL.revokeObjectURL(url);
  }
}
