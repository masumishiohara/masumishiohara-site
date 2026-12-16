import keys from "./drafts/keys.json";
import t0 from "./drafts/de.json";
import t1 from "./drafts/fr.json";
import t2 from "./drafts/es.json";
import t3 from "./drafts/zh-Hans.json";
import t4 from "./drafts/zh-Hant.json";
import t5 from "./drafts/ko.json";
import t6 from "./drafts/nl.json";
import t7 from "./drafts/it.json";
import t8 from "./drafts/pt.json";
import t9 from "./drafts/ar.json";
import t10 from "./drafts/hi.json";
import t11 from "./drafts/id.json";
import t12 from "./drafts/ru.json";

type Draft = { text: string[]; notes: string[][]; jump: string[] };
export const drafts: Record<string, Draft> = {
  de: t0,
  fr: t1,
  es: t2,
  "zh-Hans": t3,
  "zh-Hant": t4,
  ko: t5,
  nl: t6,
  it: t7,
  pt: t8,
  ar: t9,
  hi: t10,
  id: t11,
  ru: t12,
};
export const additions: Record<string, Record<string, string>> = {};
for (const [lang, d] of Object.entries(drafts)) {
  if (
    d.text.length !== keys.length ||
    d.jump.length !== 4 ||
    d.notes.length !== 22 ||
    [...d.text, ...d.jump, ...d.notes.flat()].some((s) => !s.trim())
  )
    throw Error("Invalid translation: " + lang);
  additions[lang] = Object.fromEntries(keys.map((key, i) => [key, d.text[i]]));
}
