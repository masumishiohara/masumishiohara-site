/** Validate the owner-supplied book payload before it can modify local-only drafts. */
export type BookMetadataRecord = {
  book_image: string;
  cms_work_id_candidate: string | null;
  fruit_name_ja: string;
  fruit_name_en: string;
  cultivar_name_ja: string;
  cultivar_name_en: string;
  scientific_name_exactly_as_book: string;
  scientific_name_typographic_runs: Array<{ text: string; italic: boolean }>;
  caption_ja: string;
  caption_en: string;
};
export type BookMetadataPackage = {
  format: "fruits-botanica-cms-metadata-v2";
  record_count: number;
  mapping_confirmation_received: false;
  public_release_approved: false;
  records: BookMetadataRecord[];
};
function isObject(x: unknown): x is Record<string, unknown> {
  return x !== null && typeof x === "object" && !Array.isArray(x);
}
function isString(x: unknown, required = false): x is string {
  return typeof x === "string" && x.length <= 8000 && (!required || !!x.trim());
}
export function parseBookMetadata(input: unknown): BookMetadataPackage {
  if (
    !isObject(input) ||
    input.format !== "fruits-botanica-cms-metadata-v2" ||
    input.mapping_confirmation_received !== false ||
    input.public_release_approved !== false ||
    !Array.isArray(input.records) ||
    input.records.length < 1 ||
    input.records.length > 1000 ||
    input.record_count !== input.records.length
  )
    throw Error("公開禁止と所有者未承認を保持した4項目JSONを選んでください。");
  const seenBook = new Set<string>();
  const seenIDs = new Set<string>();
  for (const item of input.records) {
    if (
      !isObject(item) ||
      !isString(item.book_image, true) ||
      !/^IMG_[0-9]+$/.test(item.book_image) ||
      seenBook.has(item.book_image)
    )
      throw Error("資料番号の重複または形式誤りです。");
    seenBook.add(item.book_image);
    if (item.cms_work_id_candidate !== null) {
      if (
        !isString(item.cms_work_id_candidate, true) ||
        !/^MS-[A-Z0-9]+-[0-9]{3,}$/.test(item.cms_work_id_candidate) ||
        seenIDs.has(item.cms_work_id_candidate)
      )
        throw Error("作品IDの重複・形式誤りです。");
      seenIDs.add(item.cms_work_id_candidate);
    }
    for (const key of [
      "fruit_name_ja",
      "fruit_name_en",
      "cultivar_name_ja",
      "cultivar_name_en",
      "scientific_name_exactly_as_book",
      "caption_ja",
      "caption_en",
    ]) {
      if (!isString(item[key], !key.startsWith("cultivar_")))
        throw Error("登録項目の形式が不正です: " + key);
    }
    if (
      !Array.isArray(item.scientific_name_typographic_runs) ||
      item.scientific_name_typographic_runs.length < 1 ||
      item.scientific_name_typographic_runs.length > 100 ||
      item.scientific_name_typographic_runs.some(
        (part: unknown) =>
          !isObject(part) ||
          !isString(part.text) ||
          typeof part.italic !== "boolean",
      ) ||
      item.scientific_name_typographic_runs
        .map((part: { text: string }) => part.text)
        .join("") !== item.scientific_name_exactly_as_book
    )
      throw Error(
        "学名の文字列と斜体・立体指定が一致しません: " + item.book_image,
      );
    if (
      item.no_image_changes !== true ||
      item.allow_publication !== false ||
      item.import_requires_owner_confirmation !== true ||
      item.owner_mapping_confirmed !== false
    )
      throw Error("画像保護・公開禁止・所有者確認の条件を満たしません。");
  }
  return input as unknown as BookMetadataPackage;
}
