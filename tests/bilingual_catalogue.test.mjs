import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import ts from 'typescript';

// Load the actual TypeScript catalogues without a Next.js server.
const require = createRequire(import.meta.url);
require.extensions['.ts'] = (mod, file) => {
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
  });
  mod._compile(outputText, file);
};
const en = require('../app/work-series-data.ts').workSeries;
const ja = require('../app/ja/work-series-data.ts').workSeries;
const jp = /[ぁ-んァ-ヶ一-龯]/u;

test('Japanese catalogue follows the source order and uses the same photographs', () => {
  assert.equal(en.length, 12);
  assert.equal(ja.length, en.length);
  const ids = new Set();
  for (const [index, original] of en.entries()) {
    const localized = ja[index];
    for (const key of ['slug', 'code', 'heroImage']) assert.equal(localized[key], original[key]);
    assert.equal(localized.title, original.jp);
    assert.match(localized.statement, jp);
    assert.equal(localized.works.length, original.works.length);
    for (const [i, work] of original.works.entries()) {
      const item = localized.works[i];
      assert.equal(item.id, work.id);
      assert.equal(item.image, work.image);
      assert.ok(existsSync(resolve('public', '.' + work.image)), work.image);
      assert.match(item.title, jp);
      assert.match(item.statement, jp);
      assert.ok(!ids.has(work.id), work.id);
      ids.add(work.id);
    }
  }
  assert.equal(ids.size, 178);
});

test('embedded catalogue styles are identical across languages', () => {
  for (const path of ['works/[slug]', 'projects/botanical-portraits']) {
    const css = prefix => readFileSync(`app/${prefix}${path}/page.tsx`, 'utf8').match(/<style>[\s\S]*?<\/style>/)?.[0];
    assert.ok(css(''), path);
    assert.equal(css('ja/'), css(''), path);
  }
});
