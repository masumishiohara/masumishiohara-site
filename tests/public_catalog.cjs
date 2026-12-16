const ts = require("typescript"),
  fs = require("fs"),
  assert = require("node:assert/strict");
for (const ext of [".ts", ".tsx"])
  require.extensions[ext] = (module, path) =>
    module._compile(
      ts.transpileModule(fs.readFileSync(path, "utf8"), {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.CommonJS,
          esModuleInterop: true,
          jsx: ts.JsxEmit.ReactJSX,
        },
      }).outputText,
      path,
    );
require.extensions[".css"] = (m) => (m.exports = {});
const { locales, pages } = require("../app/i18n/locales");
const { localize, phrase } = require("../app/i18n/public/render");
const { renderToStaticMarkup } = require("react-dom/server");
const { generateStaticParams } = require("../app/[lang]/[[...path]]/page");
assert.equal(generateStaticParams().length, 182);
const views = [
  require("../app/page").default(),
  require("../app/projects/botanical-portraits/page").default(),
  ...pages
    .filter((p) => p.startsWith("/works/"))
    .map((p) =>
      require("../app/works/[slug]/page").default({
        params: { slug: p.split("/")[2] },
      }),
    ),
];
for (const lang of locales.slice(2)) {
  const data = views
    .map((v) => renderToStaticMarkup(localize(v, lang)))
    .join("");
  assert.equal(new Set(data.match(/id="work-[^"]+"/g)).size, 178);
  const links = [...data.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]);
  assert(
    links.every(
      (l) =>
        l.startsWith("/gallery/") ||
        pages.includes(l.replace("/" + lang + "/", "/")) ||
        require("../app/i18n/routes.json").includes(l),
    ),
  );
  console.log(lang, data.length);
}
