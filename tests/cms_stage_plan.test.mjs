import "./book_metadata_import.test.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { workSeries } from "../app/work-series-data.ts";
import { projectSanityDrafts, isIsolatedDatasetName } from "../lib/cms/stage-plan.ts";

function staticCatalog() {
  return {
    projects: workSeries.map((series) => ({
      ...series,
      works: series.works.map((work) => ({ ...work, captionFor: work.id })),
    })),
    text: {},
  };
}
test("既存178点をすべてSanityの下書き候補へ安全に投影", () => {
  const c = staticCatalog();
  const p = projectSanityDrafts(c);
  assert.deepEqual([p.projectCount, p.workCount, p.documents.length], [12,178,190]);
  assert.deepEqual(p.issues, []);
  assert.deepEqual(p.missingAssets, []);
  assert.equal(p.documents.filter((d) => d._type === "work").length,178);
  assert.equal(p.documents.filter((d) => d._type === "series").length,12);
  assert.ok(p.documents.every((d) => d._id.startsWith("drafts.cms.")));
  assert.ok(p.documents.find((d) => d._id === "drafts.cms.work.MS-CS-001").sourcePath
    .endsWith("001.jpg"));
});
test("同じ作品ID・不正画像参照・間違ったキャプションは遮断", () => {
  const c = staticCatalog();
  c.projects[0].works[0].captionFor = "different";
  c.projects[0].works[1].id = c.projects[0].works[0].id;
  c.projects[0].works[2].image = "https://unauthorized.example.invalid/photo.jpg";
  const p = projectSanityDrafts(c);
  assert.ok(p.issues.some((v) => v.includes("キャプションID")));
  assert.ok(p.issues.some((v) => v.includes("作品ID")));
  assert.ok(p.issues.some((v) => v.includes("画像の参照形式")));
});
test("追加100点は画像参照確定まで公開可能扱いにしない", () => {
  const c = staticCatalog();
  const assets = {};
  for (let i = 1; i <= 100; i++) {
    const key = "local:" + i.toString(16).padStart(64, "0");
    c.projects[0].works.push({
      id: "MS-CS-" + String(500 + i),
      title: "new work " + i,
      image: key,
      statement: "",
      captionFor: "MS-CS-" + String(500 + i),
      reuse: false,
    });
    assets[key] = { assetId: "image-x" + i + "-3x4-png", sha256: key.slice(6) };
  }
  const pending = projectSanityDrafts(c);
  assert.equal(pending.workCount,278);
  assert.equal(pending.missingAssets.length,100);
  const mapped = projectSanityDrafts(c,assets);
  assert.equal(mapped.workCount,278);
  assert.equal(mapped.missingAssets.length,0);
  assert.equal(mapped.issues.length,0);
  assert.equal(mapped.documents.length,290);
});
test("意図しない画像重複と不正なSanity asset IDを遮断", () => {
  const c = staticCatalog();
  c.projects[0].works[1].image = c.projects[0].works[0].image;
  const result = projectSanityDrafts(c);
  assert.ok(result.issues.some((v)=>v.includes("画像の重複")));
  c.projects[0].works[1].image = "local:"+"a".repeat(64);
  const bad = projectSanityDrafts(c, { ["local:"+"a".repeat(64)]: {assetId:"unexpected/sanity/id"}});
  assert.ok(bad.issues.some((v)=>v.includes("アセットIDが不正")));
});

test("誤ってSanity productionやその他のデータセットを更新できない", () => {
  assert.equal(isIsolatedDatasetName("cms-stage-issue47"), true);
  for (const name of ["production", "production-copy", "staging", "prod", "cms-stage-", "cms-stage-ABC", "../production"]) {
    assert.equal(isIsolatedDatasetName(name), false, name);
  }
});
