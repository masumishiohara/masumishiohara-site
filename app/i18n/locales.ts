import routes from "./routes.json";

export const locales = [
  "en",
  "ja",
  "de",
  "fr",
  "es",
  "zh-Hans",
  "zh-Hant",
  "ko",
  "nl",
  "it",
  "pt",
  "ar",
  "hi",
  "id",
  "ru",
];
export const gallery = "/projects/botanical-portraits";
export const pages = routes.filter(
  (p) => p === "/" || p === gallery || p.startsWith("/works/"),
);
export function localeOf(path: string) {
  const first = path.split("/")[1];
  return locales.includes(first) ? first : "en";
}
export function basePath(path: string) {
  const lang = localeOf(path);
  return lang === "en" ? path : path.slice(lang.length + 1) || "/";
}
export function localized(path: string, lang: string) {
  if (lang === "en") return path;
  return "/" + lang + (path === "/" ? "" : path);
}
export function alternatives(path: string, base = "") {
  const languages = pages.includes(path) ? locales : ["en", "ja"];
  return Object.fromEntries(
    languages.map((l) => [l, base + localized(path, l)]),
  );
}
