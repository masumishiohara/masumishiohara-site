import {
  draftKey,
  legacyKey,
  panLimit,
  clampOffset,
  slotId,
  type SavedPhotoDraft,
} from "./drafts";

const limit = 32 * 1024 * 1024;
const invalid = "更新ファイルが破損しているか、形式・掲載箇所が一致しません。";

async function sha(blob: Blob) {
  const hash = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

type LegacyDraft = Omit<SavedPhotoDraft, "positionVersion"> & {
  positionVersion?: never;
};

export async function validate(
  d: SavedPhotoDraft | LegacyDraft,
): Promise<SavedPhotoDraft> {
  const legacy = d.key === legacyKey && !("positionVersion" in d);
  const bound = legacy ? 50 : panLimit;
  if (
    (!legacy && (d.key !== draftKey || d.positionVersion !== 2)) ||
    typeof d.commit !== "string" ||
    !/^[a-f0-9]{40}$/.test(d.commit) ||
    typeof d.name !== "string" ||
    !d.name.trim() ||
    d.name.length > 255 ||
    typeof d.savedAt !== "string" ||
    !Number.isFinite(Date.parse(d.savedAt)) ||
    !["3 / 4", "1 / 1", "4 / 3", "2 / 3"].includes(d.ratio) ||
    !["contain", "cover"].includes(d.fit) ||
    typeof d.paddingColor !== "string" ||
    !/^#[a-f0-9]{6}$/i.test(d.paddingColor) ||
    (legacy && !Number.isInteger(d.fitPercent)) ||
    ![d.fitPercent, d.offsetX, d.offsetY].every(
      (value) => typeof value === "number" && Number.isInteger(value * 10),
    ) ||
    d.fitPercent < 25 ||
    d.fitPercent > 200 ||
    Math.abs(d.offsetX) > bound ||
    Math.abs(d.offsetY) > bound
  )
    throw Error(invalid);
  if (
    !(d.file instanceof Blob) ||
    !d.file.size ||
    d.file.size > limit ||
    !/^image\/(jpeg|png|webp)$/.test(d.file.type)
  )
    throw Error("32 MB以内のJPEG・PNG・WebPを選んでください。");
  const bytes = new Uint8Array(await d.file.slice(0, 12).arrayBuffer());
  const magic = String.fromCharCode(...bytes);
  const type = magic.startsWith("\xff\xd8\xff")
    ? "jpeg"
    : magic.startsWith("\x89PNG\r\n\x1a\n")
      ? "png"
      : /^RIFF[\s\S]{4}WEBP/.test(magic)
        ? "webp"
        : "";
  if ("image/" + type !== d.file.type) throw Error(invalid);
  const url = URL.createObjectURL(d.file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (legacy) {
      // v1: 中央からの移動量は (枠寸法 − 表示寸法) × 旧位置 / 100。
      // 同じ比率の仮想枠で算出し、画面サイズに依存しない v2 の値に変換する。
      const [width, height] = d.ratio.split(" / ").map(Number);
      const fit = d.fit === "contain" ? Math.min : Math.max;
      const scale =
        (fit(width / img.naturalWidth, height / img.naturalHeight) *
          d.fitPercent) /
        100;
      const x = d.offsetX * (1 - (img.naturalWidth * scale) / width);
      const y = d.offsetY * (1 - (img.naturalHeight * scale) / height);
      return {
        ...d,
        key: draftKey,
        positionVersion: 2,
        offsetX: clampOffset(x),
        offsetY: clampOffset(y),
      };
    }
  } finally {
    URL.revokeObjectURL(url);
  }
  return { ...d, positionVersion: 2 };
}

// 64 hex bytes + UTF-8 JSON line + original bytes. Hash covers both metadata and image.
export async function pack(draft: SavedPhotoDraft) {
  const { file, ...values } = await validate(draft);
  const header = {
    version: 2,
    slotId,
    ...values,
    type: file.type,
    sha256: await sha(file),
  };
  const body = new Blob([JSON.stringify(header), "\n", file]);
  return new Blob([await sha(body), body], {
    type: "application/octet-stream",
  });
}

export async function unpack(input: Blob) {
  if (input.size > limit + 8192) throw Error(invalid);
  const body = input.slice(64);
  if ((await sha(body)) !== (await input.slice(0, 64).text()))
    throw Error(invalid);
  const end = new Uint8Array(await body.slice(0, 8128).arrayBuffer()).indexOf(
    10,
  );
  if (end < 0) throw Error(invalid);
  const {
    version,
    slotId: id,
    type,
    sha256,
    ...values
  } = JSON.parse(await body.slice(0, end).text());
  const file = body.slice(end + 1, body.size, type);
  if (
    (version !== 1 && version !== 2) ||
    values.key !== (version === 1 ? legacyKey : draftKey) ||
    id !== slotId ||
    (await sha(file)) !== sha256 ||
    Object.keys(values).sort().join() !==
      (version === 1
        ? "commit,fit,fitPercent,key,name,offsetX,offsetY,paddingColor,ratio,savedAt"
        : "commit,fit,fitPercent,key,name,offsetX,offsetY,paddingColor,positionVersion,ratio,savedAt")
  )
    throw Error(invalid);
  return {
    draft: await validate({ ...values, file }),
    converted: version === 1,
  };
}
