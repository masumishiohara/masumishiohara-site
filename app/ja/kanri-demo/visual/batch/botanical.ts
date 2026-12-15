// Scientific names are never normalized. Explicit emphasis is separate from
// the verbatim transcription and can be used for unusual book typography.
export type Botanical = {
  captionJa?: string;
  captionEn?: string;
  plantNameJa?: string;
  plantNameEn?: string;
  cultivarNameJa?: string;
  cultivarNameEn?: string;
  scientificName?: string;
  scientificStyle?: string;
  metadataReviewStatus?: "approved" | "pending";
  bookImage?: string;
};
export const botanicalFields = [
  "plantNameJa",
  "plantNameEn",
  "cultivarNameJa",
  "cultivarNameEn",
  "scientificName",
  "scientificStyle",
] as const;
export const privateFields = [...botanicalFields, "captionJa", "captionEn"] as const;
export const fieldLabels: Record<string, string> = {
  captionJa: "写真集キャプション JA",
  captionEn: "写真集キャプション EN",
  title: "タイトル EN",
  titleJa: "タイトル JA",
  statement: "キャプション EN",
  commentJa: "キャプション JA",
  plantNameJa: "果物名 JA",
  plantNameEn: "果物名 EN",
  cultivarNameJa: "品種名 JA",
  cultivarNameEn: "品種名 EN",
  scientificName: "学名原文",
  scientificStyle: "学名書式",
  bookImage: "写真集画像",
  metadataReviewStatus: "校正状態",
};
export function scientificParts(raw = "", marked = "") {
  if (marked) {
    const pieces = marked.split("*");
    if (
      pieces.length % 2 === 0 ||
      pieces.join("") !== raw ||
      pieces.some((s, i) => i % 2 === 1 && !s.trim())
    )
      throw Error("学名書式の * を除いた文字列を原文に一致させてください。");
    return pieces.map((text, i) => ({ text, italic: i % 2 === 1 }));
  }
  // Restrict automatic emphasis to a genus, the initial epithet, and
  // epithets following explicit ranks. Preserve hybrid signs and spaces.
  let genus = true,
    epithet = false,
    quoted = false;
  return raw.split(/(\s+|×)/u).map((text) => {
    let italic = false;
    if (!text.trim() || text === "×") return { text, italic };
    if (/^[‘'“"]/.test(text)) quoted = true;
    if (quoted) {
      if (/[’'”"]$/.test(text)) quoted = false;
      epithet = false;
    } else if (/^(var|subvar|ssp|subsp|forma|f)\.$/.test(text)) {
      genus = false;
      epithet = true;
    } else if (genus) {
      italic = /^[A-Z](?:[a-z-]+|\.)$/.test(text);
      genus = false;
      epithet = italic;
    } else if (epithet) {
      italic =
        /^[a-z][a-z-]+$/.test(text) &&
        !/^(sp|spp|cf|aff|ex|in|var|subsp|cv)$/.test(text);
      epithet = false;
    }
    return { text, italic };
  });
}
