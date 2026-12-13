import { type EditTarget, type SavedPhotoDraft, sameTarget } from "./drafts";

// Portable, local-only binary format: magic + 4-byte JSON length + JSON header + untouched photo bytes.
const MAGIC = new TextEncoder().encode("MSDRAFT1\n");
const MAX_HEADER = 16384;
const MAX_IMAGE = 100 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

type Header = {
  version: 1;
  name: string;
  mime: string;
  bytes: number;
  sha256: string;
  fitPercent: number;
  paddingColor: string;
  offsetX: number;
  offsetY: number;
  savedAt: string;
  sourceTarget: EditTarget;
};

const fail = (): never => { throw new Error("バックアップが壊れているか、選択した掲載場所と一致しません。"); };
const hashBytes = async (blob: Blob) => {
  const data = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(data), v => v.toString(16).padStart(2, "0")).join("");
};

function validHeader(value: unknown): value is Header {
  if (!value || typeof value !== "object") return false;
  const h = value as Partial<Header>;
  return h.version === 1 &&
    typeof h.name === "string" && h.name.length > 0 && h.name.length <= 255 &&
    typeof h.mime === "string" && TYPES.includes(h.mime) &&
    typeof h.bytes === "number" && Number.isSafeInteger(h.bytes) &&
      h.bytes > 0 && h.bytes <= MAX_IMAGE &&
    typeof h.sha256 === "string" && /^[a-f0-9]{64}$/.test(h.sha256) &&
    typeof h.fitPercent === "number" && Number.isInteger(h.fitPercent) &&
      h.fitPercent >= 25 && h.fitPercent <= 200 &&
    typeof h.paddingColor === "string" && /^#[a-fA-F0-9]{6}$/.test(h.paddingColor) &&
    typeof h.offsetX === "number" && Number.isFinite(h.offsetX) &&
      Math.abs(h.offsetX) <= 0.5 &&
    typeof h.offsetY === "number" && Number.isFinite(h.offsetY) &&
      Math.abs(h.offsetY) <= 0.5 &&
    typeof h.savedAt === "string" && Number.isFinite(Date.parse(h.savedAt)) &&
    !!h.sourceTarget && h.sourceTarget.verified === true &&
    typeof h.sourceTarget.slotId === "string" && typeof h.sourceTarget.seriesSlug === "string" &&
    typeof h.sourceTarget.assetPath === "string" && typeof h.sourceTarget.sourcePage === "string" &&
    typeof h.sourceTarget.sourceExpression === "string";
}

export async function createDraftBackup(draft: SavedPhotoDraft): Promise<Blob> {
  if (!draft.sourceTarget?.verified || !draft.file || !TYPES.includes(draft.file.type) ||
      draft.file.size <= 0 || draft.file.size > MAX_IMAGE) fail();
  const header: Header = {
    version: 1,
    name: draft.name,
    mime: draft.file.type,
    bytes: draft.file.size,
    sha256: await hashBytes(draft.file),
    fitPercent: draft.fitPercent,
    paddingColor: draft.paddingColor,
    offsetX: draft.offsetX,
    offsetY: draft.offsetY,
    savedAt: draft.savedAt,
    sourceTarget: draft.sourceTarget,
  };
  if (!validHeader(header)) fail();
  const bytes = new TextEncoder().encode(JSON.stringify(header));
  if (bytes.length > MAX_HEADER) fail();
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, bytes.length, false);
  return new Blob([MAGIC, length, bytes, draft.file], { type: "application/octet-stream" });
}

export async function readDraftBackup(backup: File, target: EditTarget, key: string): Promise<SavedPhotoDraft> {
  if (!target.verified || backup.size < MAGIC.length + 4 || backup.size > MAX_IMAGE + MAX_HEADER + MAGIC.length + 4) fail();
  const prefix = new Uint8Array(await backup.slice(0, MAGIC.length + 4).arrayBuffer());
  if (!MAGIC.every((v, i) => prefix[i] === v)) fail();
  const length = new DataView(prefix.buffer).getUint32(MAGIC.length, false);
  if (length <= 0 || length > MAX_HEADER) fail();
  const offset = MAGIC.length + 4 + length;
  if (offset >= backup.size) fail();
  let header: unknown;
  try {
    header = JSON.parse(await backup.slice(MAGIC.length + 4, offset).text());
  } catch { fail(); }
  if (!validHeader(header) || backup.size - offset !== header.bytes ||
      !sameTarget(header.sourceTarget, target)) fail();
  const image = backup.slice(offset, backup.size, header.mime);
  if (await hashBytes(image) !== header.sha256) fail();
  // Rendering is performed by the existing image editor, which also rejects undecodable files.
  return {
    key, file: image, name: header.name,
    fitPercent: header.fitPercent, paddingColor: header.paddingColor,
    offsetX: header.offsetX, offsetY: header.offsetY,
    savedAt: header.savedAt, sourceTarget: target,
  };
}
