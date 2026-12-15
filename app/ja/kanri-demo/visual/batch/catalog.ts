import { scientificParts } from "./botanical";
import type { Botanical } from "./botanical";
import {
  workSeries,
  type WorkItem,
  type WorkSeries,
} from "../../../../work-series-data";
import originals from "./inventory.json";
import { isValidProjectSlug } from "../../../../../lib/cms/project-identifiers";

export type Item = WorkItem & Botanical & {
  titleJa?: string;
  commentJa?: string;
  alt?: string;
  altJa?: string;
  captionFor: string;
  hidden?: boolean;
  reuse?: boolean;
  filename?: string;
};
export type Project = Omit<WorkSeries, "works"> & {
  works: Item[];
  descriptionJa?: string;
};
export type Catalog = {
  projects: Project[];
  text: Record<string, Record<string, { from: string; to: string }>>;
};
export type Asset = {
  hash: string;
  width: number;
  height: number;
  file?: Blob;
};
export type Library = Record<string, Asset>;
export const inventory: Library = originals;
export const baseline: Catalog = {
  projects: workSeries.map((p) => ({
    ...p,
    works: p.works.map((w) => ({ ...w, captionFor: w.id })),
  })),
  text: {},
};
export const all = (c: Catalog) => c.projects.flatMap((p) => p.works);
export const visible = (p: Project) => p.works.filter((w) => !w.hidden);
export const home = "/";
export const indexPath = "/projects/botanical-portraits";
export const pathOf = (slug: string) => "/works/" + slug;
export const infoPages = [
  "/",
  "/ja",
  "/about",
  "/ja/about",
  "/exhibitions",
  "/ja/exhibitions",
  "/dossier",
  "/archive",
  "/curatorial",
  "/editorial",
  "/acquisitions",
  "/collaborations",
  "/process",
  "/information",
  "/press",
  "/contact",
  "/ja/contact",
];
export const assetKey = (hash: string) => "local:" + hash;
export const byId = (c: Catalog) => new Map(all(c).map((w) => [w.id, w]));
export const baselineById = byId(baseline);
// Match approvedInput and the published series page after a reorder.
export const cover = (p: Project) => p.works.find(w=>!w.hidden);
export const translated = (w: Item, ja: boolean) => ({
  title: ja && w.titleJa ? w.titleJa : w.title,
  statement: ja && w.commentJa ? w.commentJa : w.statement,
  alt: ja ? w.altJa || w.titleJa || w.alt || w.title : w.alt || w.title,
});
export async function digest(data: Blob) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", await data.arrayBuffer()),
  );
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function validate(c: Catalog, library: Library) {
  const errors: string[] = [],
    warnings: string[] = [];
  const ids = new Set<string>(),
    slugs = new Set<string>(),
    seen = new Map<string, string>();
  const bookImages = new Set<string>();
  const captions = new Map<string, string>();
  for (const w of all(c)) {
    const current = library[w.image];
    if (w.bookImage) {
      const source = w.bookImage.trim().toUpperCase();
      if (!source || bookImages.has(source)) errors.push("写真集画像IDの欠損・重複 " + w.id);
      bookImages.add(source);
    }
    if (ids.has(w.id) || !w.id.trim()) errors.push("作品ID重複・欠損 " + w.id);
    ids.add(w.id);
    if (
      !current ||
      !current.width ||
      !current.height ||
      (w.image.startsWith("local:") && !current.file)
    )
      errors.push("参照切れ " + w.id);
    if (w.captionFor !== w.id) errors.push("キャプションID不一致 " + w.id);
    try { scientificParts(w.scientificName, w.scientificStyle); }
    catch { errors.push("学名書式の不一致 " + w.id); }
    if (w.hidden) continue;
    if (!w.title.trim()) errors.push("タイトル欠損 " + w.id);
    if (!w.titleJa?.trim() || !w.commentJa?.trim())
      warnings.push("日本語未入力 " + w.id);
    if (!w.statement.trim()) warnings.push("英語説明なし " + w.id);
    if (!current) continue;
    const other = seen.get(current.hash);
    if (other && !w.reuse && !all(c).find((old) => old.id === other)?.reuse)
      errors.push("画像の重複 " + other + " / " + w.id);
    if (!other || !w.reuse) seen.set(current.hash, w.id);
    if (w.reuse) warnings.push("明示的な再利用 " + w.id);
    for (const value of [w.title, w.statement, w.titleJa, w.commentJa, w.captionJa, w.captionEn]) {
      if (!value) continue;
      const embedded: string[] = value.match(/\bMS-[A-Z0-9]+-\d{3,}\b/gi) ?? [];
      if (embedded.some((id) => id.toUpperCase() !== w.id))
        errors.push("別作品のIDを含む文章 " + w.id);
    }
    const original = baselineById.get(w.id);
    if (original && original.title !== w.title)
      captions.set(original.title, w.id);
  }
  for (const w of all(c))
    if (captions.has(w.title) && captions.get(w.title) !== w.id)
      warnings.push("タイトル取り違えの可能性 " + w.id);
  for (const p of c.projects) {
    if (slugs.has(p.slug) || !isValidProjectSlug(p.slug) || !p.title.trim())
      errors.push("プロジェクト設定不備 " + p.slug);
    slugs.add(p.slug);
    if (!visible(p).length) errors.push("掲載作品なし " + p.code);
    if (!p.jp.trim() || !p.descriptionJa?.trim())
      warnings.push("日本語の系列情報未入力 " + p.code);
  }
  for (const id of baselineById.keys())
    if (!ids.has(id)) errors.push("既存作品の欠損 " + id);
  return { errors, warnings };
}

export type Job = {
  file: File;
  id: string;
  replace: boolean;
  asset?: Asset;
  error?: string;
};
export function plan(
  files: File[],
  c: Catalog,
  p: Project,
  selection: Set<string>,
  mode: "add" | "replace",
) {
  const known = byId(c);
  const reserved = new Set(known.keys());
  const requested = (file: File) => {
    const stem = file.name.replace(/\.[^.]+$/, "").toUpperCase();
    return new RegExp("^" + p.code + "-[0-9]{3,}$").test(stem)
      ? stem
      : undefined;
  };
  for (const file of files) {
    const value = requested(file);
    if (value) reserved.add(value);
  }
  let next = 1;
  return files.map((file): Job => {
    const stem = file.name.replace(/\.[^.]+$/, "").toUpperCase();
    const matched = known.get(stem) ?? known.get(p.code + "-" + stem);
    if (mode === "replace") {
      const target =
        matched ??
        (files.length === 1 &&
        selection.size === 1 &&
        !/(^|-)[0-9]{3,}$/.test(stem)
          ? known.get([...selection][0])
          : undefined);
      if (!target || !selection.has(target.id))
        return {
          file,
          id: stem,
          replace: true,
          error: "選択中の作品IDとファイル名が一致しません",
        };
      return { file, id: target.id, replace: true };
    }
    if (matched)
      return {
        file,
        id: matched.id,
        replace: false,
        error: "登録済みIDです。差替モードを選んでください",
      };
    const explicit = requested(file);
    if (explicit) return { file, id: explicit, replace: false };
    let id: string;
    do {
      id = p.code + "-" + String(next++).padStart(3, "0");
    } while (reserved.has(id));
    reserved.add(id);
    return { file, id, replace: false };
  });
}

export async function inspect(file: File): Promise<Asset> {
  if (
    !/^image\/(png|jpeg|webp)$/.test(file.type) ||
    !file.size ||
    file.size > 32 * 1024 * 1024
  )
    throw Error("32 MB 以下の JPEG・PNG・WebP が必要です");
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const head = String.fromCharCode(...bytes);
  const mime = head.startsWith("\xff\xd8\xff")
    ? "image/jpeg"
    : head.startsWith("\x89PNG\r\n\x1a\n")
      ? "image/png"
      : /^RIFF[\s\S]{4}WEBP/.test(head)
        ? "image/webp"
        : "";
  if (mime !== file.type) throw Error("ファイル形式不一致");
  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;
  bitmap.close();
  return { file, width, height, hash: await digest(file) };
}
export function applyJobs(c: Catalog, slug: string, jobs: Job[]) {
  const next = structuredClone(c);
  const target = next.projects.find((p) => p.slug === slug)!;
  const known = byId(next);
  for (const j of jobs) {
    const image = assetKey(j.asset!.hash);
    if (j.replace)
      Object.assign(known.get(j.id)!, {
        image,
        filename: j.file.name,
        reuse: false,
      });
    else
      target.works.push({
        id: j.id,
        captionFor: j.id,
        image,
        filename: j.file.name,
        title: j.file.name.replace(/\.[^.]+$/, ""),
        statement: "",
      });
  }
  return next;
}
