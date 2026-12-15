import {
  all,
  baselineById,
  byId,
  inventory,
  type Catalog,
  type Item,
} from "./catalog";
import { botanicalFields, scientificParts } from "./botanical";

export const headers = [
  "workId",
  "titleJa",
  "titleEn",
  "captionJa",
  "captionEn",
  ...botanicalFields,
  "bookImage",
  "websiteImage",
  "imageSha256",
  "matchStatus",
  "metadataReviewStatus",
];
const bilingual = ["titleJa", "title", "commentJa", "statement"] as const;
type Field =
  | (typeof bilingual)[number]
  | (typeof botanicalFields)[number]
  | "captionJa" | "captionEn"
  | "bookImage"
  | "metadataReviewStatus";
type Change = { field: Field; before: string; after: string };
export type ImportRow = {
  workId: string;
  bookImage: string;
  image: string;
  hash: string;
  reason: string;
  changes: Change[];
};
export type Plan = {
  book: boolean;
  rows: ImportRow[];
  errors: string[];
  next: Catalog;
};

// Excel-style quoted cells allow paragraphs, tabs and literal quotes.
function parse(input: string) {
  if (input.length > 2_000_000 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(input))
    throw Error("TSVのサイズまたは制御文字を確認してください。");
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false,
    closed = false;
  const source = input.replace(/^\uFEFF/, "");
  for (let i = 0; i <= source.length; i++) {
    const ch = source[i] ?? "\n";
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else cell += ch;
    } else if (ch === "\t" || ch === "\r" || ch === "\n") {
      row.push(cell);
      cell = "";
      closed = false;
      if (ch !== "\t") {
        if (row.some((s) => s.trim())) rows.push(row);
        row = [];
        if (ch === "\r" && source[i + 1] === "\n") i++;
      }
    } else if (closed) throw Error("引用符の後の区切りが不正です。");
    else if (ch === '"' && !cell) quoted = true;
    else cell += ch;
    if (rows.length > 2001 || row.length > headers.length)
      throw Error("行数・列数の上限を超えています。");
  }
  if (quoted) throw Error("閉じていない引用符があります。");
  return rows;
}
export function planImport(input: string, catalog: Catalog, ja: boolean): Plan {
  const next = structuredClone(catalog),
    targets = byId(next);
  const errors: string[] = [],
    rows: ImportRow[] = [];
  let book = false;
  try {
    const data = parse(input);
    const header =
      data[0]?.[0]?.toLowerCase() === "workid" ? data.shift() : undefined;
    const count = header?.length ?? data[0]?.length;
    book = count === headers.length;
    if (!data.length || ![3, 5, headers.length].includes(count))
      throw Error("3列・5列または写真集用のTSVを選択してください。");
    if (
      (book && !header) ||
      (header &&
        count !== 3 &&
        header.some((s, i) => s.toLowerCase() !== headers[i].toLowerCase()))
    )
      throw Error("ヘッダーの名前と順番をひな形に合わせてください。");
    if (targets.size !== all(next).length)
      throw Error("下書きの作品IDが重複しています。");
    const seen = new Set<string>(),
      images = new Set<string>(),
      sources = new Set<string>();
    const attached = new Map(
      all(next)
        .filter((w) => w.bookImage)
        .map((w) => [w.bookImage!.toUpperCase(), w.id]),
    );
    for (const [index, line] of data.entries()) {
      const id = line[0].trim(),
        work = targets.get(id);
      const record = Object.fromEntries(
        headers.map((key, i) => [key, line[i] ?? ""]),
      );
      const source = record.bookImage.trim();
      const row: ImportRow = {
        workId: id,
        bookImage: source,
        image: work?.image ?? "",
        hash: inventory[work?.image ?? ""]?.hash ?? "",
        reason: "",
        changes: [],
      };
      rows.push(row);
      try {
        if (line.length !== count) throw Error("列数が異なります");
        if (id && seen.has(id)) throw Error("作品ID重複");
        if (id) seen.add(id);
        if (book) {
          if (!source) throw Error("写真集画像IDがありません");
          const key = source.toUpperCase();
          if (
            sources.has(key) ||
            (attached.has(key) && attached.get(key) !== id)
          )
            throw Error("写真集画像の重複または別作品への登録があります");
          sources.add(key);
          if (
            !["confirmed", "candidate", "pending", "unmatched"].includes(
              record.matchStatus,
            ) ||
            !["approved", "pending"].includes(record.metadataReviewStatus)
          )
            throw Error("照合・校正状態が不正です");
          if (
            record.matchStatus !== "confirmed" ||
            record.metadataReviewStatus !== "approved"
          ) {
            row.reason =
              "保留 ・ " +
              record.matchStatus +
              " / " +
              record.metadataReviewStatus;
          }
          if (!id && row.reason) continue;
        }
        if (!work || work.captionFor !== id)
          throw Error("作品IDまたはキャプションの参照が不明です");
        if (book) {
          if (images.has(row.hash))
            throw Error("掲載画像が別の行と重複しています");
          images.add(row.hash);
          if (
            !row.hash ||
            work.image !== baselineById.get(id)?.image ||
            record.websiteImage !== work.image ||
            record.imageSha256 !== row.hash
          )
            throw Error("原本のパス・SHA-256と作品IDが一致しません");
          if (row.reason) continue;
          if (work.bookImage && work.bookImage !== source)
            throw Error("既存の写真集画像IDと異なります");
          scientificParts(record.scientificName, record.scientificStyle);
        }
        const fields: Field[] =
          count === 3
            ? ja
              ? ["titleJa", "commentJa"]
              : ["title", "statement"]
            : [...bilingual, ...(book ? botanicalFields : [])];
        if (
          !line.slice(1, fields.length + 1).some((s) => s.trim()) ||
          (count === 3 && !line[1].trim())
        )
          throw Error("登録対象の文字がありません");
        function change(target: Item, field: Field, after: string) {
          const before = target[field] ?? "";
          if (before === after) return;
          if (
            after.length >
            (field === "title" || field === "titleJa" ? 200 : 20000)
          )
            throw Error("文字数の上限を超えています");
          if (
            (after.match(/\bMS-[A-Z0-9]+-\d{3,}\b/gi) ?? []).some(
              (ref: string) => ref.toUpperCase() !== id.toUpperCase(),
            )
          )
            throw Error("別作品のIDが含まれています");
          row.changes.push({ field, before, after });
          Object.assign(target, { [field]: after });
        }
        for (const [n, field] of fields.entries()) {
          const value = line[n + 1];
          if (value.trim()) change(work, field, value);
        }
        if (book) {
          if (
            record.scientificName.trim() &&
            !record.scientificStyle &&
            work.scientificStyle &&
            row.changes.some((c) => c.field === "scientificName")
          )
            change(work, "scientificStyle", "");
          change(work, "bookImage", source);
          change(work, "metadataReviewStatus", "approved");
        } else if (
          row.changes.length &&
          work.metadataReviewStatus === "approved"
        )
          change(work, "metadataReviewStatus", "pending");
        if (!row.changes.length) row.reason = "変更なし";
      } catch (e) {
        row.reason = e instanceof Error ? e.message : "不正な行";
        errors.push(index + 1 + "件目 " + id + " ・ " + row.reason);
      }
    }
  } catch (e) {
    errors.push(e instanceof Error ? e.message : "TSVを読み込めません");
  }
  return { book, rows, errors, next: errors.length ? catalog : next };
}
