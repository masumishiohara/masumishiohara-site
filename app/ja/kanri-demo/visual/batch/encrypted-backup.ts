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
const MAX_SNAPSHOTS = 200;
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
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds },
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
  await addCipher(encoder.encode(JSON.stringify(manifest)));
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
  return new Blob([encoder.encode(MAGIC), length, heading, ...parts],
    { type: "application/octet-stream" });
}
