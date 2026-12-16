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
