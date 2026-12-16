const ts = require("typescript"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
require.extensions[".ts"] = (module, path) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(path, "utf8"), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText,
    path,
  );
const {
  entries,
  builtIn,
  original,
  initial,
  validateDraft,
  translateLabel,
} = require("../app/ja/kanri-demo/visual/multi/model.ts");
assert.equal(entries.length, 179);
assert.equal(new Set(entries.map((e) => e.id)).size, 179);
const missing = new Set();
for (const { id } of entries) {
  validateDraft(initial(id));
  for (const lang of builtIn)
    for (const [key, value] of Object.entries(original(id, lang)))
      if (!value?.trim()) missing.add([id, lang, key].join("/"));
}
console.log(
  entries.length,
  builtIn.length,
  missing.size,
  [...missing].slice(0, 10),
);
assert.equal(missing.size, 0);
const {
  translateCopy,
} = require("../app/ja/kanri-demo/visual/multi/translate.ts");
const {
  languages,
  canonical,
} = require("../app/ja/kanri-demo/visual/multi/model.ts");
for (const l of Object.keys(languages)) assert.equal(canonical(l), l);
assert.equal(canonical("ro"), "ro");
assert.throws(() => canonical("../"));
console.log("language choices", Object.keys(languages).length);
async function testEngine() {
  const latin = "Pyrus  × 'Example' L.";
  const source = {
    title: "Pear MS-CS-002",
    body: "Fruit " + latin + "\n2026 https://example.org",
    alt: "Pear",
  };
  const ctrl = new AbortController();
  const translate = () =>
    translateCopy(source, "en", "fr", latin, ctrl.signal, () => {});
  await assert.rejects(translate, /ブラウザー/);
  let transform = (s) =>
    s.replace("Pear", "Poire").replace("Fruit", "Le fruit");
  global.Translator = {
    availability: async () => "available",
    create: async () => ({
      translate: async (s) => transform(s),
      destroy() {},
    }),
  };
  assert.deepEqual(await translate(), {
    title: "Poire MS-CS-002",
    body: "Le fruit " + latin + "\n2026 https://example.org",
    alt: "Poire",
  });
  transform = (s) => s.replace("⟦0⟧", "");
  await assert.rejects(translate, /保持/);
  ctrl.abort();
  await assert.rejects(translate);
  console.log("Translator adapter checks passed with a simulated model");
}
testEngine().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
