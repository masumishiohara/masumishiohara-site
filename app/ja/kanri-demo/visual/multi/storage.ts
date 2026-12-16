import { type Draft, validateDraft } from "./model";

export type Revision = { draft: Draft; at: number };
type Row = Revision & { hash: string };
const storeName = "revisions";
const conflict = "履歴が競合しています。再読み込みして内容を確認してください。";
const invalid = "バックアップの形式が正しくないか、履歴が破損しています。";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("masumi-local-multilingual-drafts", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName, { keyPath: ["draft.id", "at"] });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

// Keep reads and conditional writes in one active transaction. Crypto and file
// operations must finish before entering it. Resolve only after commit.
async function transaction<T, R>(
  mode: IDBTransactionMode,
  read: (store: IDBObjectStore) => IDBRequest<T>,
  apply: (data: T, store: IDBObjectStore) => R,
): Promise<R> {
  const db = await openDatabase();
  try {
    return await new Promise<R>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      let result: R;
      let error: unknown;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(error ?? tx.error ?? Error("履歴を保存できませんでした。"));
      const request = read(store);
      request.onsuccess = () => {
        try {
          result = apply(request.result, store);
        } catch (e) {
          error = e;
          tx.abort();
        }
      };
    });
  } finally {
    db.close();
  }
}

function range(id: string) {
  // Include malformed numeric timestamps so they fail validation instead of disappearing.
  return IDBKeyRange.bound([id], [id, []], false, true);
}

export async function historyFor(id: string): Promise<Revision[]> {
  const rows = await verifiedRows(range(id));
  return rows.reverse().map(({ draft, at }) => ({ draft, at }));
}

const utf8 = new TextEncoder();
function uint32(n: number) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, n);
  return bytes;
}

// A record contains one UTF-8 JSON line and the unmodified image bytes.
function encode(draft: Draft) {
  const { id, latin, copy, photo } = draft;
  const metadata = JSON.stringify({ id, latin, copy, type: photo?.type ?? null });
  return new Blob([metadata, "\n", photo ?? ""]).arrayBuffer();
}

async function digest(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
}

function validTimestamp(at: number) {
  return Number.isSafeInteger(at) && at > 0 && Number.isFinite(new Date(at).getTime());
}

async function verifiedBytes(row: Row) {
  if (!validTimestamp(row.at)) throw Error(invalid);
  validateDraft(row.draft);
  const data = await encode(row.draft);
  if (await digest(data) !== row.hash) throw Error(invalid);
  return data;
}

async function verifiedRows(query?: IDBKeyRange): Promise<Row[]> {
  const rows: Row[] = await transaction("readonly", s => s.getAll(query), data => data);
  // Serial verification avoids buffering every original photograph at once.
  for (const row of rows) await verifiedBytes(row);
  return rows;
}

// Web Crypto cannot run inside an active IDB transaction. Check the append-only
// log again under the write lock so another tab cannot change the checked prefix.
async function appendVerified(
  query: IDBKeyRange | undefined,
  append: (rows: Row[], store: IDBObjectStore) => number,
) {
  const checked = await verifiedRows(query);
  return transaction("readwrite", s => s.getAll(query), (rows: Row[], store) => {
    if (rows.length !== checked.length || rows.some((row, i) =>
      row.at !== checked[i].at || row.hash !== checked[i].hash ||
      row.draft.id !== checked[i].draft.id
    )) throw Error(conflict);
    return append(checked, store);
  });
}

export async function saveDraft(d: Draft, expected: number): Promise<number> {
  const draft = structuredClone(d);
  validateDraft(draft);
  const hash = await digest(await encode(draft));
  return appendVerified(range(draft.id), (rows, s) => {
    const last = rows.length ? rows[rows.length - 1].at : 0;
    if (last !== expected) throw Error(conflict);
    const at = Math.max(Date.now(), last + 1);
    if (!validTimestamp(at)) throw Error(invalid);
    s.add({ draft, at, hash });
    return at;
  });
}

// MSB1 | random salt (16) | random IV prefix (8) | record count (4) |
// authenticated empty frame | [ciphertext size (4), encrypted record]...
// Bind header and frame order to every GCM tag. Each record can be processed
// independently, avoiding a single plaintext buffer for the entire archive.
const magic = "MSB1";
const headerSize = 32;
async function cipher(password: string, header: Uint8Array<ArrayBuffer>) {
  if (!password.trim()) throw Error("バックアップ用パスワードを入力してください。");
  const material = await crypto.subtle.importKey("raw", utf8.encode(password), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt: header.slice(4, 20) },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
  function params(index: number) {
    const iv = new Uint8Array(12);
    iv.set(header.subarray(20, 28));
    iv.set(uint32(index), 8);
    return { name: "AES-GCM", iv, additionalData: header };
  }
  return {
    encrypt: (i: number, data: ArrayBuffer) => crypto.subtle.encrypt(params(i), key, data),
    decrypt: async (i: number, data: ArrayBuffer) => {
      try {
        return await crypto.subtle.decrypt(params(i), key, data);
      } catch {
        throw Error("パスワードが違うか、バックアップが破損しています。");
      }
    },
  };
}

export async function exportBackup(password: string): Promise<Blob> {
  const rows: Row[] = await transaction("readonly", s => s.getAll(), data => data);
  const header = crypto.getRandomValues(new Uint8Array(headerSize));
  header.set(utf8.encode(magic));
  header.set(uint32(rows.length), 28);
  const { encrypt } = await cipher(password, header);
  const parts: BlobPart[] = [header, await encrypt(0, new ArrayBuffer(0))];
  for (const [i, row] of rows.entries()) {
    const data = await verifiedBytes(row);
    const bytes = await new Blob([String(row.at), "\n", data]).arrayBuffer();
    const encrypted = await encrypt(i + 1, bytes);
    parts.push(uint32(encrypted.byteLength), new Blob([encrypted]));
  }
  return new Blob(parts, { type: "application/octet-stream" });
}

async function decode(bytes: ArrayBuffer): Promise<Row> {
  const view = new Uint8Array(bytes);
  const first = view.indexOf(10);
  const end = view.indexOf(10, first + 1);
  if (first < 1 || end < 0) throw Error(invalid);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const timestamp = decoder.decode(view.subarray(0, first));
  const at = Number(timestamp);
  if (!validTimestamp(at) || String(at) !== timestamp) throw Error(invalid);
  const { id, latin, copy, type } = JSON.parse(decoder.decode(view.subarray(first + 1, end)));
  if (type !== null && typeof type !== "string") throw Error(invalid);
  const photo = type === null ? null : new Blob([view.subarray(end + 1)], { type });
  const draft = { id, latin, copy, photo };
  validateDraft(draft);
  const hash = await digest(await encode(draft));
  if (hash !== await digest(bytes.slice(first + 1))) throw Error(invalid);
  return { draft, at, hash };
}

export async function importBackup(file: Blob, password: string): Promise<number> {
  let offset = 0;
  async function take(size: number) {
    if (offset + size > file.size) throw Error(invalid);
    const start = offset;
    offset += size;
    return file.slice(start, offset).arrayBuffer();
  }
  const header = new Uint8Array(await take(headerSize));
  if (new TextDecoder().decode(header.slice(0, 4)) !== magic) throw Error(invalid);
  const { decrypt } = await cipher(password, header);
  await decrypt(0, await take(16));
  const count = new DataView(header.buffer).getUint32(28);
  const incoming = new Map<string, Row[]>();
  for (let i = 1; i <= count; i++) {
    const size = new DataView(await take(4)).getUint32(0);
    const row = await decode(await decrypt(i, await take(size)));
    const series = incoming.get(row.draft.id) ?? [];
    if (series.length && series[series.length - 1].at >= row.at) throw Error(invalid);
    series.push(row);
    incoming.set(row.draft.id, series);
  }
  if (offset !== file.size) throw Error(invalid);

  // Accept only a shared prefix for each ID. Reimport is idempotent, older
  // copies never erase newer revisions, divergent branches never interleave.
  return appendVerified(undefined, (local, store) => {
    const prefixes = new Map<string, number>();
    for (const row of local) {
      const id = row.draft.id;
      const index = prefixes.get(id) ?? 0;
      const other = incoming.get(id)?.[index];
      if (other && (other.at !== row.at || other.hash !== row.hash)) throw Error(conflict);
      prefixes.set(id, index + 1);
    }
    let added = 0;
    for (const [id, series] of incoming) {
      for (const row of series.slice(prefixes.get(id) ?? 0)) {
        store.add(row);
        added++;
      }
    }
    return added;
  });
}
