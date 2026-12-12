import { authenticate, registerDevice } from "./device";
import { digest, makeReport, recheck, type Data, type Review } from "./review";

type Device = Awaited<ReturnType<typeof registerDevice>>;
type Copy = { originalHash: string; slotId: string; backup: Blob; candidate: Blob; current: Blob };
type Batch = { id: string; copies: Copy[] };
type RecordMap = { device: Device; batch: Batch };

// 専用 DB のみ。下書き DB の更新権限を使わない。
async function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("visual-rehearsal", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("local");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("local", mode);
      const request = run(tx.objectStore("local"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || Error());
    });
  } finally { db.close(); }
}
const read = <K extends keyof RecordMap>(key: K): Promise<RecordMap[K] | undefined> =>
  transaction("readonly", store => store.get(key));

export async function state() {
  return { registered: !!await read("device"), stored: !!await read("batch") };
}
export async function register() {
  const device = await registerDevice();
  await transaction("readwrite", store => store.add(device, "device"));
}

async function authorize(signal: AbortSignal) {
  try {
    const device = await read("device");
    if (!device) throw Error();
    await authenticate(device, signal);
  } catch { throw Error("端末認証に失敗したか、キャンセルされました。"); }
}

export async function discard(signal: AbortSignal) {
  const batch = await read("batch");
  if (!batch) return;
  await authorize(signal);
  await change(batch.id, undefined, signal);
}

// 別タブで入れ替わった試験データには触れない。
function change(id: string, replacement: Batch | undefined, signal: AbortSignal) {
  return transaction("readwrite", store => {
    const current = store.get("batch");
    current.onsuccess = () => {
      if (signal.aborted || current.result?.id !== id) store.transaction.abort();
      else if (replacement) store.put(replacement, "batch");
      else store.delete("batch");
    };
    return current;
  });
}

export async function compareFile(file: File, data: Data, review: Review) {
  if (!file.size || file.size > 256 * 1024) throw Error();
  const input = JSON.parse(await file.text());
  const checks: Record<string, boolean> = {};
  for (const { target } of review.rows) {
    if (!target) throw Error();
    checks["pc:" + target.slotId] = checks["phone:" + target.slotId] = true;
  }
  const time = input.source.verifiedAt;
  if (new Date(time).toISOString() !== time || Date.parse(time) > Date.now() + 60000) throw Error();
  const expected = makeReport(data, review, checks, time);
  // 同じ確認票の出力順を使用し、未確認・余分な項目・別の比較元も拒否。
  if (JSON.stringify(input) !== JSON.stringify(expected)) throw Error();
}

const sha = async (file: Blob) => digest(await file.arrayBuffer());

async function verifyBatch(id: string, review: Review, swapped: boolean) {
  const batch = await read("batch");
  if (!batch || batch.id !== id || batch.copies.length !== review.rows.length) throw Error();
  for (const [index, copy] of batch.copies.entries()) {
    const row = review.rows[index];
    if (copy.slotId !== row.target?.slotId || await sha(copy.backup) !== row.original?.sha256 ||
        await sha(copy.candidate) !== row.candidateHash ||
        await sha(copy.current) !== (swapped ? row.candidateHash : row.original?.sha256)) throw Error();
  }
  return batch;
}

export async function rehearse(data: Data, review: Review, doc: Document, signal: AbortSignal,
  progress: (text: string) => void, invalidate: () => void) {
  await authorize(signal);
  progress("端末認証済み。元画像と候補を試験領域に保管しています…");
  const id = crypto.randomUUID();
  const copies: Copy[] = [];
  for (const { draft, target, original, candidateHash } of review.rows) {
    if (!target || !original || !candidateHash) throw Error();
    const res = await fetch(target.assetPath, { cache: "no-store", signal });
    const backup = await res.blob();
    if (!res.ok || await sha(backup) !== original.sha256 || await sha(draft.file) !== candidateHash)
      throw Error("元画像または候補が一致しません。");
    copies.push({ originalHash: original.sha256, slotId: target.slotId, backup, current: backup, candidate: draft.file });
  }
  signal.throwIfAborted();
  await transaction("readwrite", store => store.add({ id, copies }, "batch"));
  const saved = await verifyBatch(id, review, false);
  progress("保管・バックアップ済み。比較元と下書きを再照合しています…");
  try { await recheck(data, review, doc, signal); }
  catch {
    invalidate();
    throw Error("最終照合に失敗しました。試験用の差し替えを中止しました。");
  }
  const swapped = saved.copies.map(copy => ({ ...copy, current: copy.candidate }));
  await change(id, { id, copies: swapped }, signal);
  // 差し替え後の障害を想定。画面を離れても復元は最後まで行う。
  try {
    await verifyBatch(id, review, true);
    progress("試験用の差し替えを確認。障害を想定し、元画像を復元しています…");
  } finally {
    const restored = saved.copies.map(copy => ({ ...copy, current: copy.backup }));
    await change(id, { id, copies: restored }, new AbortController().signal);
    await verifyBatch(id, review, false);
  }
}

// タブの強制終了後も、新しい下書きに依存せず試験領域だけを復元できる。
export async function recover(signal: AbortSignal) {
  await authorize(signal);
  const batch = await read("batch");
  if (!batch?.copies.length) throw Error();
  for (const copy of batch.copies) {
    if (await sha(copy.backup) !== copy.originalHash) throw Error("バックアップが一致しないため復元を停止しました。");
  }
  const copies = batch.copies.map(copy => ({ ...copy, current: copy.backup }));
  await change(batch.id, { ...batch, copies }, signal);
  const result = await read("batch");
  if (result?.id !== batch.id || result.copies.length !== copies.length) throw Error();
  for (const [i, copy] of result.copies.entries()) {
    if (await sha(copy.current) !== copies[i].originalHash) throw Error();
  }
}
