/**
 * Fully local, streaming-ish AES-GCM backup: opaque encrypted bytes only.
 * No user work, original photograph, passphrase or encryption key is posted
 * to Sanity, Vercel, GitHub or any remote service by these functions.
 *
 * File format MSCMS1 (v1):
 * [8 ASCII bytes][4 byte BE header length][header JSON][encrypted chunks...]
 * Header includes only salt, random nonces and ciphertext byte lengths.
 * First encrypted chunk stores all catalog history and the asset manifest.
 */
import {
  all, baseline, digest, inventory, validate,
  type Asset, type Catalog, type Library,
} from "./catalog";
import type { State } from "./storage";

const MAGIC = "MSCMS1\r\n";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const CHUNK = 1024 * 1024;
const ITERATIONS = 310000;
const MAX_HEADER = 3 * 1024 * 1024;
const MAX_ASSETS = 4000;
const MAX_SNAPSHOTS = 2000;
const MAX_ARCHIVE = 4 * 1024 * 1024 * 1024;
// Segment zero contains the complete history and can exceed one image chunk.
const MAX_MANIFEST = 128 * 1024 * 1024;
export const BACKUP_EXTENSION = ".mscms";

type Segment = { size: number; iv: string };
type Header = {
  format: "masumi-cms-encrypted"; version: 1;
  salt: string; iterations: number; segments: Segment[];
};
type AssetEntry = {
  key: string; hash: string; width: number; height: number;
  type: string; size: number; first: number; count: number;
};
type Manifest = { format: 1; savedAt: string; state: State; assets: AssetEntry[] };

function b64(bytes: Uint8Array) {
  let result = "";
  for (const byte of bytes) result += String.fromCharCode(byte);
  return btoa(result);
}
function fromB64(str: string) {
  const result = atob(str);
  return Uint8Array.from(result, (char) => char.charCodeAt(0));
}
function validatePassphrase(passphrase: string) {
  if (passphrase.length < 12 || passphrase.length > 300)
    throw Error("バックアップ用のパスフレーズは12文字以上300文字以内にしてください。");
}
async function makeKey(passphrase: string, salt: Uint8Array, rounds: number) {
  const base = await crypto.subtle.importKey(
    "raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"],
  );
  const saltBuffer = new ArrayBuffer(salt.byteLength);
  new Uint8Array(saltBuffer).set(salt);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBuffer, iterations: rounds },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}
function auth(index: number) { return encoder.encode("MasumiShioharaCMS:v1:" + index); }
function assetRefs(state: State) {
  const keys = new Set<string>();
  for (const revision of state.history)
    for (const work of all(revision.catalog)) keys.add(work.image);
  return [...keys].sort();
}
function verifyState(state: State) {
  if (!state || !Array.isArray(state.history) ||
    state.history.length > MAX_SNAPSHOTS ||
    (state.history.length ? state.head !== state.history[0]?.id : state.head !== "")) {
    throw Error("バックアップの履歴構造が不正です。");
  }
  const versions = new Set<string>();
  for (const revision of state.history) {
    if (!revision || !revision.id || versions.has(revision.id) ||
      !revision.catalog || !Array.isArray(revision.catalog.projects)) {
      throw Error("バックアップの履歴に重複・欠損があります。");
    }
    versions.add(revision.id);
    if (revision.catalog.projects.length > 200 ||
      all(revision.catalog).length > 2000)
      throw Error("作品数が安全上限を超えています。");
  }
  if (state.published && !versions.has(state.published))
    throw Error("確認版の参照が不正です。");
}
async function sourceBlob(key: string, library: Library) {
  if (library[key]?.file) return library[key].file!;
  if (!/^\/gallery\/[a-z0-9-]+\/\d{3,5}\.(jpg|jpeg|png|webp)$/i.test(key) ||
    !inventory[key]) {
    throw Error("写真原本がこの端末にありません: " + key);
  }
  const response = await fetch(key, { cache: "no-cache", credentials: "same-origin" });
  if (!response.ok) throw Error("写真原本を取得できません: " + key);
  return response.blob();
}
export async function exportEncryptedBackup(
  state: State, library: Library, passphrase: string,
  progress: (done: number, total: number) => void = () => {},
  source: (key: string, lib: Library) => Promise<Blob> = sourceBlob,
): Promise<Blob> {
  validatePassphrase(passphrase);
  verifyState(state);
  if (!state.history.length) throw Error("先に下書きを一括保存してください。");
  for (const revision of state.history) {
    const { errors } = validate(revision.catalog, library);
    if (errors.length) throw Error("復元できない履歴があります。最新版のみの保存をご確認ください。" + errors[0]);
  }
  const keys = assetRefs(state);
  if (keys.length > MAX_ASSETS) throw Error("写真の参照数が多すぎます。");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await makeKey(passphrase, salt, ITERATIONS);
  const sources: Array<{ entry: AssetEntry; file: Blob }> = [];
  let index = 1;
  for (let i = 0; i < keys.length; i++) {
    const assetKey = keys[i];
    const asset = library[assetKey];
    if (!asset) throw Error("画像の管理情報がありません: " + assetKey);
    const file = await source(assetKey, library);
    if (!file.size || file.size > 64 * 1024 * 1024)
      throw Error("画像原本の大きさが安全上限を超えています: " + assetKey);
    if ((await digest(file)) !== asset.hash)
      throw Error("画像原本のSHA-256が一致しません: " + assetKey);
    const count = Math.ceil(file.size / CHUNK);
    sources.push({ entry: {
      key: assetKey, hash: asset.hash, width: asset.width,
      height: asset.height, type: file.type || "application/octet-stream",
      size: file.size, first: index, count,
    }, file });
    index += count;
    progress(i + 1, keys.length * 2);
  }

  const manifest: Manifest = {
    format: 1, savedAt: new Date().toISOString(),
    state, assets: sources.map((entry) => entry.entry),
  };
  const parts: BlobPart[] = [];
  const segments: Segment[] = [];
  async function addCipher(plaintext: BufferSource) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: auth(segments.length) },
      key, plaintext,
    );
    segments.push({ size: encrypted.byteLength, iv: b64(iv) });
    parts.push(encrypted);
  }
  const metadata = encoder.encode(JSON.stringify(manifest));
  if (metadata.byteLength > MAX_MANIFEST)
    throw Error("履歴が大きすぎます。最新版のみの保存をご確認ください。");
  await addCipher(metadata);
  let done = 0;
  for (const { entry, file } of sources) {
    for (let offset = 0; offset < file.size; offset += CHUNK) {
      await addCipher(await file.slice(offset, offset + CHUNK).arrayBuffer());
    }
    if (segments.length !== entry.first + entry.count)
      throw Error("バックアップの構築中に参照が不整合になりました。");
    progress(keys.length + ++done, keys.length * 2);
  }
  const header: Header = {
    format: "masumi-cms-encrypted", version: 1,
    salt: b64(salt), iterations: ITERATIONS, segments,
  };
  const heading = encoder.encode(JSON.stringify(header));
  if (heading.length > MAX_HEADER) throw Error("バックアップのヘッダーが大きすぎます。");
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, heading.length, false);
  const archive = new Blob([encoder.encode(MAGIC), length, heading, ...parts],
    { type: "application/octet-stream" });
  if (archive.size > MAX_ARCHIVE)
    throw Error("暗号化ファイルが復元上限の4GBを超えています。");
  return archive;
}


export type DecryptedBackup = {
  state: State; recovered: Library; savedAt: string;
  photoCount: number; fileSize: number;
};
/**
 * Decrypt and verify the entire file before touching IndexedDB.
 * Wrong passwords, incomplete uploads and tampered files fail closed.
 */
export async function decryptEncryptedBackup(
  input: Blob, passphrase: string,
  progress: (done: number, total: number) => void = () => {},
): Promise<DecryptedBackup> {
  validatePassphrase(passphrase);
  if (input.size < 30 || input.size > MAX_ARCHIVE)
    throw Error("バックアップファイルのサイズが不正です。");
  const prefix = new Uint8Array(await input.slice(0, 12).arrayBuffer());
  if (decoder.decode(prefix.slice(0, 8)) !== MAGIC)
    throw Error("この形式のバックアップは読み込めません。");
  const headerLength = new DataView(prefix.buffer).getUint32(8, false);
  if (headerLength < 50 || headerLength > MAX_HEADER ||
    input.size < 12 + headerLength) throw Error("バックアップのヘッダーが不正です。");
  let header: Header;
  try {
    header = JSON.parse(await input.slice(12, 12 + headerLength).text()) as Header;
  } catch { throw Error("バックアップのヘッダーを読めません。"); }
  if (header.format !== "masumi-cms-encrypted" || header.version !== 1 ||
    header.iterations !== ITERATIONS || !Array.isArray(header.segments) ||
    header.segments.length === 0 || header.segments.length > 100000 ||
    typeof header.salt !== "string" || fromB64(header.salt).length !== 16)
    throw Error("サポート対象外、または破損したバックアップです。");

  const offsets: number[] = [];
  let offset = 12 + headerLength;
  for (const segment of header.segments) {
    if (typeof segment?.size !== "number" || segment.size < 16 ||
      segment.size > (offsets.length === 0 ? MAX_MANIFEST : CHUNK) + 16 ||
      typeof segment.iv !== "string" || fromB64(segment.iv).length !== 12)
      throw Error("バックアップの暗号化データ構造が不正です。");
    offsets.push(offset);
    offset += segment.size;
  }
  if (offset !== input.size) throw Error("バックアップが途中で欠けています。");
  const key = await makeKey(passphrase, fromB64(header.salt), header.iterations);
  async function decrypted(index: number) {
    const part = header.segments[index];
    if (!part) throw Error("バックアップの暗号化画像データがありません。");
    try {
      return await crypto.subtle.decrypt(
        {
          name: "AES-GCM", iv: fromB64(part.iv),
          additionalData: auth(index),
        },
        key, await input.slice(offsets[index], offsets[index] + part.size).arrayBuffer(),
      );
    } catch {
      throw Error("復号に失敗しました。パスフレーズまたはファイルの整合性を確認してください。");
    }
  }
  let manifest: Manifest;
  try {
    manifest = JSON.parse(decoder.decode(await decrypted(0))) as Manifest;
  } catch {
    throw Error("バックアップの復号または内容の確認に失敗しました。");
  }
  if (!manifest || manifest.format !== 1 || !Array.isArray(manifest.assets) ||
    typeof manifest.savedAt !== "string" || manifest.assets.length > MAX_ASSETS)
    throw Error("バックアップの管理情報が不正です。");
  verifyState(manifest.state);
  const used = new Set<string>();
  const recovered: Library = { ...inventory };
  const refs = new Set(assetRefs(manifest.state));
  if (refs.size !== manifest.assets.length)
    throw Error("バックアップに必要な写真が欠けています。");
  let nextPart = 1;
  for (const [i, meta] of manifest.assets.entries()) {
    if (!meta || !refs.has(meta.key) || used.has(meta.key) ||
      !/^\/gallery\/[a-z0-9-]+\/\d{3,5}\.(jpg|jpeg|png|webp)$/i.test(meta.key) &&
      !/^local:[a-f0-9]{64}$/.test(meta.key) ||
      meta.hash.length !== 64 || !/^[0-9a-f]{64}$/.test(meta.hash) ||
      !Number.isInteger(meta.width) || meta.width < 1 ||
      !Number.isInteger(meta.height) || meta.height < 1 ||
      !Number.isInteger(meta.size) || meta.size < 1 ||
      meta.size > 64 * 1024 * 1024 ||
      meta.first !== nextPart || !Number.isInteger(meta.count) ||
      meta.count !== Math.ceil(meta.size / CHUNK) ||
      meta.count < 1 || meta.count > 64 ||
      !["image/jpeg", "image/png", "image/webp", "application/octet-stream"].includes(meta.type))
      throw Error("画像原本の管理情報に不備があります。");
    used.add(meta.key);
    const parts: BlobPart[] = [];
    for (let p = 0; p < meta.count; p++) {
      const plaintext = await decrypted(nextPart++);
      const expected = Math.min(CHUNK, meta.size - p * CHUNK);
      if (plaintext.byteLength !== expected)
        throw Error("画像データの長さが一致しません: " + meta.key);
      parts.push(plaintext);
    }
    const original = new Blob(parts, { type: meta.type });
    if (original.size !== meta.size || await digest(original) !== meta.hash)
      throw Error("画像SHA-256が一致しません: " + meta.key);
    if (inventory[meta.key]) {
      const fromSite = inventory[meta.key];
      if (meta.hash !== fromSite.hash ||
        meta.width !== fromSite.width || meta.height !== fromSite.height)
        throw Error("現在のサイトの元画像とバックアップが一致しません: " + meta.key);
      // Originals are verified but not duplicated in browser storage: the
      // static site already keeps them and historical gallery IDs remain.
    } else {
      if (meta.key !== "local:" + meta.hash)
        throw Error("ローカル画像の参照とSHA-256が一致しません。");
      recovered[meta.key] = {
        hash: meta.hash, width: meta.width,
        height: meta.height, file: original,
      };
    }
    progress(i + 1, manifest.assets.length);
  }
  if (nextPart !== header.segments.length || used.size !== refs.size)
    throw Error("バックアップに未照合の写真が残っています。");
  for (const revision of manifest.state.history) {
    const check = validate(revision.catalog as Catalog, recovered);
    if (check.errors.length)
      throw Error("作品情報を復元できません: " + check.errors.slice(0, 3).join(" / "));
  }
  return {
    state: manifest.state, recovered,
    savedAt: manifest.savedAt, photoCount: used.size,
    fileSize: input.size,
  };
}

/** Atomic import: preserve previous draft as a recovery record, all or nothing. */
export async function commitRestoredBackup(
  backup: DecryptedBackup, expectedHead: string,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open("ms-gallery-v1", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("state")) db.createObjectStore("state");
      if (!db.objectStoreNames.contains("assets")) db.createObjectStore("assets");
    };
    request.onerror = () => reject(request.error ?? Error("保存領域を開けません。"));
    request.onblocked = () => reject(Error("ほかのタブで編集中です。閉じて再試行してください。"));
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(["state", "assets"], "readwrite");
      const snapshots = tx.objectStore("state");
      const assets = tx.objectStore("assets");
      let conflict = false;
      const read = snapshots.get("current");
      read.onsuccess = () => {
        const current = read.result as State | undefined;
        if ((current?.head ?? "") !== expectedHead) {
          conflict = true;
          tx.abort();
          return;
        }
        if (current?.history?.length) {
          snapshots.put(current, "recovery-last");
        }
        for (const [key, asset] of Object.entries(backup.recovered)) {
          if (key.startsWith("local:")) assets.put(asset, key);
        }
        snapshots.put(backup.state, "current");
      };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => {
        db.close();
        reject(Error(conflict
          ? "別タブで変更が保存されました。復元せずに終了します。"
          : "バックアップの復元に失敗しました。元の下書きは維持しています。"));
      };
      tx.onerror = () => {
        // Abort also fires, and provides the user-facing reason.
      };
    };
  });
}


/**
 * Recover the draft that was active immediately before importing an encrypted
 * backup. Only the local IndexedDB is touched; this also swaps the two states
 * so an accidental rollback can be reversed without losing image assets.
 */
export async function hasImportRecovery(): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("ms-gallery-v1", 1);
    open.onerror = () => reject(Error("保存領域を開けません。"));
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains("state")) db.createObjectStore("state");
      if (!db.objectStoreNames.contains("assets")) db.createObjectStore("assets");
    };
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("state", "readonly");
      const check = tx.objectStore("state").get("recovery-last");
      check.onsuccess = () => { db.close(); resolve(!!check.result); };
      check.onerror = () => { db.close(); reject(Error("復元履歴を取得できません。")); };
    };
  });
}
export async function rollbackImportedDraft(expectedHead: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open("ms-gallery-v1", 1);
    req.onerror = () => reject(Error("保存領域を開けません。"));
    req.onblocked = () => reject(Error("ほかのタブを閉じてください。"));
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("state", "readwrite");
      const store = tx.objectStore("state");
      let reason = "復元前の下書きがありません。";
      const current = store.get("current");
      current.onsuccess = () => {
        const active = current.result as State | undefined;
        if ((active?.head ?? "") !== expectedHead) {
          reason = "別タブで保存済みです。再読込してください。";
          tx.abort(); return;
        }
        const recovery = store.get("recovery-last");
        recovery.onsuccess = () => {
          if (!recovery.result) { tx.abort(); return; }
          store.put(recovery.result, "current");
          if (active?.history?.length) store.put(active, "recovery-last");
          else store.delete("recovery-last");
        };
      };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => { db.close(); reject(Error(reason)); };
    };
  });
}
