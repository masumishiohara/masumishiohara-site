import { pageDrafts, type EditTarget, type SavedPhotoDraft } from "../drafts";
import { matches, snapshot, validFile, validMetadata, type Snapshot } from "./snapshot";

export const pages = { home: "/", works: "/projects/botanical-portraits" };
export type PageKey = keyof typeof pages;
export type Data = { source: Snapshot; drafts: SavedPhotoDraft[]; path: string; page: PageKey };
export type Checks = Record<string, boolean>;
const endpoint = "/ja/kanri-demo/visual/compare/published";

export async function loadSource(page: PageKey, signal: AbortSignal, local: boolean): Promise<Snapshot> {
  if (!local) {
    try {
      const result = await fetch(endpoint + "?page=" + page, { signal, cache: "no-store" });
      if (result.ok) {
        const { html, origin } = await result.json();
        return { ...snapshot(html, origin, true), pageHash: await digest(new TextEncoder().encode(html).buffer) };
      }
    } catch {
      if (signal.aborted) throw Error();
    }
  }
  const result = await fetch(pages[page], { signal, cache: "no-store" });
  if (!result.ok) throw Error();
  return {
    ...snapshot(await result.text(), location.origin, false),
    fallbackReason: local ? "公開ページの画像・スタイルまたは配置の検証に失敗しました。" :
      "公開ページのHTMLを取得または検証できませんでした。",
  };
}

export async function digest(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
}

// 取得するのは照合済みの元画像だけ。下書きのハッシュは端末内で計算する。
async function originalVersion(data: Data, path: string, signal: AbortSignal) {
  const res = await fetch(path, { signal, cache: "no-store" });
  if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) throw Error();
  const reference = await digest(await res.arrayBuffer());
  if (!data.source.live) return { reference, sha256: reference };
  const params = new URLSearchParams({ page: data.page, origin: data.source.origin, original: path });
  const result = await fetch(endpoint + "?" + params, { signal, cache: "no-store" });
  if (!result.ok) throw Error();
  const { sha256 } = await result.json();
  if (typeof sha256 !== "string" || !/^[a-f0-9]{64}$/.test(sha256)) throw Error();
  return { reference, sha256 };
}

export type Review = Awaited<ReturnType<typeof inspect>>;
export type Row = {
  draft: SavedPhotoDraft;
  target?: EditTarget;
  original: Awaited<ReturnType<typeof originalVersion>> | null;
  candidateHash: string | null;
  error: string;
};

export async function inspect(data: Data, doc: Document, signal: AbortSignal) {
  const { source, path, drafts } = data;
  const items = matches(doc, path, source, drafts);
  const versions = new Map<string, ReturnType<typeof originalVersion>>();
  const pageHash = source.pageHash ?? await digest(new TextEncoder().encode(source.html).buffer);
  const rows: Row[] = [];
  for (const draft of drafts) {
    signal.throwIfAborted();
    const item = items.find(entry => entry.draft === draft);
    const target = item?.target;
    const id = draft.sourceTarget?.slotId;
    let error = "";
    if (!id) error = "編集箇所IDが未登録です。";
    else if (drafts.filter(d => d.sourceTarget?.slotId === id).length !== 1 ||
        Array.from(doc.querySelectorAll("[data-editor-slot]")).filter(el => el.getAttribute("data-editor-slot") === id).length > 1)
      error = "編集箇所IDが重複しています。";
    else if (!validFile(draft.file)) error = "写真ファイルがないか、サイズ・形式が不正です。";
    else if (!validMetadata(draft)) error = "下書きの調整値・作品名・日時を確認できません。";
    else if (!target) error = "編集箇所・シリーズ・元画像の照合に失敗しました。";

    let original: Awaited<ReturnType<typeof originalVersion>> | null = null;
    let candidateHash: string | null = null;
    if (target) {
      const asset = target.assetPath;
      if (!versions.has(asset)) versions.set(asset, originalVersion(data, asset, signal));
      try {
        original = await versions.get(asset)!;
        if (original.reference !== original.sha256) error = "公開元の画像が試作版の元画像と異なります。";
      } catch { error = "元画像のバージョンを照合できません。"; }
      try { candidateHash = await digest(await draft.file.arrayBuffer()); }
      catch { error = "下書き写真のSHA-256を計算できません。"; }
    }
    rows.push({ draft, target, original, candidateHash, error });
  }
  const signature = await digest(new TextEncoder().encode(JSON.stringify([source.live, source.origin, pageHash,
    rows.map(({ draft, original, candidateHash, error }) => [
      draft.key, draft.sourceTarget, draft.savedAt, draft.name, draft.fitPercent, draft.paddingColor,
      draft.offsetX, draft.offsetY, original, candidateHash, error,
    ]),
  ])).buffer);
  return { signature, pageHash, rows, verifiedAt: new Date().toISOString() };
}

export async function recheck(data: Data, review: Review, doc: Document, signal: AbortSignal) {
  const [source, drafts] = await Promise.all([
    loadSource(data.page, signal, !data.source.live),
    pageDrafts(data.path),
  ]);
  if (source.live !== data.source.live || source.origin !== data.source.origin || source.html !== data.source.html ||
      source.pageHash !== data.source.pageHash)
    throw Error("比較元が変更されたか、公開ページを再取得できません。");
  const current = await inspect({ ...data, source, drafts }, doc, signal);
  if (current.signature !== review.signature) throw Error("元画像または下書きの再照合に失敗しました。");
  return current.verifiedAt;
}

// 出力は許可したメタデータだけで組み立てる。下書きオブジェクトや表示用 URL をコピーしない。
export function makeReport(data: Data, review: Review, checks: Checks, verifiedAt: string) {
  const changes = review.rows.map(({ target, draft, original, candidateHash, error }) => {
    if (!target || !candidateHash || !original || error) throw Error();
    return {
      slotId: target.slotId, seriesId: target.seriesSlug, location: target.label,
      original: { path: target.assetPath, sha256: original.sha256, referenceSha256: original.reference },
      candidate: { fileName: draft.name, sizeBytes: draft.file.size, sha256: candidateHash },
      adjustments: { fitPercent: draft.fitPercent, offsetX: draft.offsetX, offsetY: draft.offsetY, paddingColor: draft.paddingColor },
      updatedAt: new Date(draft.savedAt).toISOString(),
      checks: {
        uniqueSlotAndSource: true, originalMatches: original.sha256 === original.reference,
        decoded: true, layoutUnchanged: true,
        pc: !!checks["pc:" + target.slotId], smartphone: !!checks["phone:" + target.slotId],
      },
    };
  });
  const report = {
    schemaVersion: 1, dryRun: true, publicationApproved: false,
    source: { type: data.source.live ? "published" : "preview", origin: data.source.origin,
      fallbackReason: data.source.fallbackReason, path: data.path, pageSha256: review.pageHash, verifiedAt },
    status: !data.source.live ? "本番確認未完了" :
      changes.every(c => c.checks.pc && c.checks.smartphone) ? "端末内の目視確認済み" : "目視確認未完了",
    checks: { publishedSource: data.source.live, sourceUnchanged: true, draftsUnchanged: true },
    changes,
  };
  const json = JSON.stringify(report, null, 2);
  if (!changes.length || /blob:|data:/i.test(json)) throw Error();
  return report;
}

export function download(data: Data, review: Review, checks: Checks, verifiedAt: string) {
  const json = JSON.stringify(makeReport(data, review, checks, verifiedAt), null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `公開前確認票-${data.page}-${verifiedAt.slice(0, 10)}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
