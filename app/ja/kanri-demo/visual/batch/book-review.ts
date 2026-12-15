import {
  parseBookMetadata,
  type BookMetadataRecord,
} from "./book-metadata-import";
import {
  all,
  baseline,
  baselineById,
  byId,
  digest,
  inventory,
  type Catalog,
} from "./catalog";
import { scientificParts } from "./botanical";
import type { Plan, ImportRow } from "./metadata-import";

export type Entry = BookMetadataRecord & { crop?: string; suggestion?: string };
export type Batch = { sha: string; records: Entry[] };
const htmlHash =
  "9e563a05db9eb225d425711950822c718d0812357e2bbb8a1f3a0691a44f5179";
const inventoryHash =
  "8bb1de474b5c1ca41fcb0c6a23715c82aae6c4ec42d0a4f0237a58631429ff9e";

// Parse only the reviewed offline export. Never execute scripts or mount imported markup.
function offline(text: string) {
  const template = document.createElement("template");
  template.innerHTML = text;
  const source = JSON.parse(text.split("const RECORDS=")[1].split(";")[0]);
  const records = Array.from(
    template.content.querySelectorAll(".entry"),
    (el, i) => {
      const r = source[i];
      if (el.getAttribute("data-photo") !== r.source_photo)
        throw Error("資料順が異なります");
      const captions = el.querySelectorAll(".captions p");
      const runs = Array.from(
        el.querySelector(".scientific")!.childNodes,
        (node) => ({ text: node.textContent, italic: node.nodeName === "I" }),
      );
      return {
        book_image: r.source_photo,
        cms_work_id_candidate: r.internal_match.candidate_work_id,
        fruit_name_ja: r.fruit_name_ja,
        fruit_name_en: r.fruit_name_en,
        cultivar_name_ja: r.cultivar_name_ja,
        cultivar_name_en: r.cultivar_name_en,
        scientific_name_exactly_as_book: r.scientific_name_exact,
        scientific_name_typographic_runs: runs,
        caption_ja: captions[0].textContent,
        caption_en: captions[1].textContent,
        crop: el.querySelector("img")!.getAttribute("src"),
        suggestion: i === 17 ? "MS-AT-007" : undefined,
        no_image_changes: true,
        allow_publication: false,
        import_requires_owner_confirmation: true,
        owner_mapping_confirmed: false,
      };
    },
  );
  return {
    format: "fruits-botanica-cms-metadata-v2",
    record_count: 26,
    mapping_confirmation_received: false,
    public_release_approved: false,
    records,
  };
}

export async function readBatch(file: File): Promise<Batch> {
  if (file.size > 10_000_000) throw Error("10MB以下の資料を選んでください");
  const sha = await digest(file);
  const text = new TextDecoder("utf-8", { fatal: true }).decode(
    await file.arrayBuffer(),
  );
  const html = sha === htmlHash;
  if (!html && !text.trimStart().startsWith("{"))
    throw Error(
      "照合済みHTMLのハッシュと一致しません。元ファイルを選択してください。",
    );
  const refs = all(baseline).map((w) => [
    w.id,
    w.image,
    inventory[w.image]?.hash,
  ]);
  if ((await digest(new Blob([JSON.stringify(refs)]))) !== inventoryHash)
    throw Error("掲載台帳が変わりました。再照合が必要です");
  const pkg = parseBookMetadata(html ? offline(text) : JSON.parse(text));
  const records = pkg.records.map((item: Entry) => {
    const id = item.cms_work_id_candidate;
    if (id && !baselineById.has(id)) throw Error("未知の作品ID " + id);
    const raw = item.scientific_name_exactly_as_book;
    const emphasis = (parts: { text: string; italic: boolean }[]) =>
      parts
        .flatMap((p) =>
          Array.from(p.text, (c) => (/\s/.test(c) ? null : p.italic)),
        )
        .filter((v) => v !== null)
        .join();
    if (
      raw.includes("*") ||
      emphasis(scientificParts(raw)) !==
        emphasis(item.scientific_name_typographic_runs)
    )
      throw Error("学名の書体を確認してください " + item.book_image);
    return {
      ...item,
      crop: html ? item.crop : undefined,
      suggestion: html ? item.suggestion : undefined,
    };
  });
  return { sha, records };
}
export function fields(r: Entry) {
  return {
    plantNameJa: r.fruit_name_ja,
    plantNameEn: r.fruit_name_en,
    cultivarNameJa: r.cultivar_name_ja,
    cultivarNameEn: r.cultivar_name_en,
    scientificName: r.scientific_name_exactly_as_book,
    scientificStyle: r.scientific_name_typographic_runs
      .map((p) => (p.italic ? "*" + p.text + "*" : p.text))
      .join(""),
    captionJa: r.caption_ja,
    captionEn: r.caption_en,
    bookImage: r.book_image,
    metadataReviewStatus: "approved" as const,
  };
}

export function reviewPlan(
  records: Entry[],
  catalog: Catalog,
  selected: Set<string>,
): Plan {
  const next = structuredClone(catalog),
    targets = byId(next),
    errors: string[] = [];
  const seen = new Set<string>();
  const rows = records.map((r) => {
    const id = r.cms_work_id_candidate || "",
      work = targets.get(id),
      image = baselineById.get(id)?.image || "";
    const row: ImportRow = {
      workId: id,
      image,
      hash: inventory[image]?.hash || "",
      bookImage: r.book_image,
      reason: "",
      changes: [],
    };
    if (!id) {
      row.reason = "保留・未確定";
      return row;
    }
    if (
      !work ||
      !row.hash ||
      work.image !== image ||
      work.captionFor !== id ||
      work.hidden ||
      seen.has(row.hash)
    ) {
      row.reason = "ID・原本・掲載状態を再確認";
      errors.push(id + " " + row.reason);
      return row;
    }
    seen.add(row.hash);
    const values = fields(r);
    for (const field of Object.keys(values) as (keyof typeof values)[]) {
      const before = work[field] ?? "",
        after = values[field];
      if (before !== after) row.changes.push({ field, before, after });
    }
    if (
      all(catalog).some(
        (w) => w.id !== id && w.bookImage?.toUpperCase() === r.book_image,
      ) ||
      row.changes.some((c) => c.before !== "")
    )
      row.reason = "競合・既存値を保護";
    else if (!row.changes.length) row.reason = "変更なし";
    else if (!selected.has(r.book_image)) row.reason = "未選択";
    else Object.assign(work, values);
    return row;
  });
  return { book: true, next: errors.length ? catalog : next, rows, errors };
}
