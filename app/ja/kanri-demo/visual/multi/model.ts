import { workSeries } from "../../../../work-series-data";
import botany from "../../../../i18n/botany.json";
import home from "../../../../i18n/home.json";
import { locales } from "../../../../i18n/locales";
import homeWords from "../../../../i18n/public/home.json";
import workWords from "../../../../i18n/public/works.json";
import ar from "../../../../i18n/public/ar.json";
import hi from "../../../../i18n/public/hi.json";
import id from "../../../../i18n/public/id.json";
import ru from "../../../../i18n/public/ru.json";

export type Copy = { title: string; body: string; alt: string; fruit?: string; cultivar?: string; caption?: string };
export type Draft = {
  id: string;
  photo: Blob | null;
  latin: string;
  copy: Record<string, Copy>;
};
export const languages: Record<string, string> = {
  ja: "日本語",
  en: "英語",
  de: "ドイツ語",
  fr: "フランス語",
  es: "スペイン語",
  "zh-Hans": "中国語（簡体）",
  "zh-Hant": "中国語（繁体）",
  ko: "韓国語",
  nl: "オランダ語",
  it: "イタリア語",
  pt: "ポルトガル語",
  ar: "アラビア語",
  hi: "ヒンディー語",
  ru: "ロシア語",
  bn: "ベンガル語",
  id: "インドネシア語",
  tr: "トルコ語",
  vi: "ベトナム語",
  th: "タイ語",
  pl: "ポーランド語",
  sv: "スウェーデン語",
  fi: "フィンランド語",
  da: "デンマーク語",
  no: "ノルウェー語",
  uk: "ウクライナ語",
  el: "ギリシャ語",
  cs: "チェコ語",
  he: "ヘブライ語",
  fa: "ペルシャ語",
  ur: "ウルドゥー語",
  ms: "マレー語",
  fil: "フィリピノ語",
  ta: "タミル語",
  sw: "スワヒリ語",
};
export const builtIn = [...locales];
const perLanguage: Record<string, Record<string, string>> = { ar, hi, id, ru };
const ja: Record<string, string> = {
  ...home,
  ...botany,
  Works: "作品",
  About: "プロフィール",
  Exhibitions: "展示・掲載",
  Contact: "お問い合わせ",
};
const words: Record<string, Record<string, string>> = {
  ...homeWords,
  ...workWords,
};
export function translateLabel(english: string, lang: string): string {
  const key = english.trim().replace(/\s+/g, " ");
  if (
    lang === "en" ||
    /^(?:MS-[A-Z0-9-]+|MASUMI SHIOHARA|contact@masumishiohara\.com|[^a-zA-Z]+)$/.test(
      key,
    )
  )
    return key;
  if (lang === "ja" && Object.hasOwn(ja, key)) return ja[key];
  const dictionary = Object.hasOwn(perLanguage, lang) ? perLanguage[lang] : undefined;
  if (dictionary && Object.hasOwn(dictionary, key)) return dictionary[key];
  if (Object.hasOwn(words, key) && words[key][lang]) return words[key][lang];
  const numbered = key.match(/^(.+) (\d{3})$/);
  if (numbered) {
    const base = translateLabel(numbered[1], lang);
    if (base) return base + " " + numbered[2];
  }
  return "";
}
const primary = workSeries.find(
  (s) => s.slug === "black-ground-botanical-works",
)!;
export const entries = [
  {
    id: "home",
    image: primary.heroImage,
    title: "Botanical forms held in silence, precision, and light.",
    statement: Object.keys(home).find((k) =>
      k.startsWith("Masumi Shiohara works with cultivated fruit,"),
    )!,
    group: "トップ",
    alt: primary.title + " by Masumi Shiohara",
  },
  ...workSeries.flatMap((s) =>
    s.works.map((w) => ({ ...w, group: s.jp, alt: w.title })),
  ),
];
export function original(id: string, lang: string): Copy {
  const e = entries.find((e) => e.id === id)!;
  return {
    title: translateLabel(e.title, lang),
    body: translateLabel(e.statement, lang),
    alt: translateLabel(e.alt, lang),
  };
}
export function initial(id: string): Draft {
  return {
    id,
    photo: null,
    latin: "",
    copy: { ja: original(id, "ja"), en: original(id, "en") },
  };
}
export function canonical(value: string) {
  const lang = Intl.getCanonicalLocales(value.trim())[0];
  if (
    !lang ||
    !/^([a-z]{2,3})(-[A-Z][a-z]{3})?(-[A-Z]{2}|-\d{3})?$/.test(lang) ||
    lang === "und"
  )
    throw Error("言語コードを確認してください。");
  return lang;
}
export function validateDraft(d: unknown): asserts d is Draft {
  const bad = () => {
    throw Error("作品番号・画像・原稿の形式を確認してください。");
  };
  const o = d as Draft;
  if (
    !o ||
    !entries.some((e) => o.id === e.id) ||
    typeof o.latin !== "string" ||
    o.latin.length > 500 ||
    /[<>]/.test(o.latin.replace(/<i>[^<>]+<\/i>/g, "")) ||
    !o.copy?.ja ||
    !o.copy.en
  )
    bad();
  if (
    o.photo !== null &&
    (!(o.photo instanceof Blob) ||
      !["image/jpeg", "image/png", "image/webp"].includes(o.photo.type) ||
      !o.photo.size ||
      o.photo.size > 20 * 1024 * 1024)
  )
    bad();
  for (const [lang, c] of Object.entries(o.copy)) {
    if (
      canonical(lang) !== lang ||
      !c ||
      typeof c.title !== "string" ||
      typeof c.body !== "string" ||
      typeof c.alt !== "string" ||
      c.title.length > 500 ||
      c.body.length > 20000 ||
      c.alt.length > 1000 ||
      (["fruit","cultivar","caption"] as const).some(k => {
        const value = c[k];
        return value !== undefined && (typeof value !== "string" ||
          value.length > (k === "caption" ? 20000 : 500));
      })
    )
      bad();
  }
}
