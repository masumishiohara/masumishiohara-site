import { test } from "node:test";
import assert from "node:assert/strict";
import { workSeries } from "../app/work-series-data.ts";
import { projectApprovedPublicSeries } from "../lib/cms/public-series-projection.ts";

const baseline = () => ({
  projects: workSeries.map((p) => ({
    ...p, works: p.works.map((w) => ({ ...w, captionFor: w.id })),
  })),
  text: {},
});

test("published baseline retains all 12 series and 178 works", () => {
  const output = projectApprovedPublicSeries(baseline());
  assert.deepEqual(output, workSeries);
  assert.equal(output.length, 12);
  assert.equal(output.reduce((n, p) => n + p.works.length, 0), 178);
});

test("published work keeps bilingual metadata and owner-approved alt, not private editor details", () => {
  const data = baseline();
  const work = data.projects[0].works[0];
  Object.assign(work, {
    titleJa: "果実の作品", commentJa: "日本語キャプション",
    alt: "Botanical artwork", altJa: "果実の写真作品",
    filename: "UNPUBLISHED-PRIVATE-FILENAME.jpg",
    internalNotes: "PRIVATE-DRAFT-NOTES",
  });
  const output = projectApprovedPublicSeries(data);
  const published = output[0].works[0];
  assert.equal(published.titleJa, "果実の作品");
  assert.equal(published.commentJa, "日本語キャプション");
  assert.equal(published.alt, "Botanical artwork");
  assert.equal(published.altJa, "果実の写真作品");
  assert.equal("filename" in published, false);
  assert.equal("internalNotes" in published, false);
});

test("hidden work is not served and cannot remain the series cover", () => {
  const data = baseline();
  data.projects[0].works[0].hidden = true;
  data.projects[0].works[0].titleJa = "PRIVATE-UNRELEASED";
  const output = projectApprovedPublicSeries(data);
  assert.equal(output.reduce((n, p) => n + p.works.length, 0), 177);
  assert.equal(output[0].heroImage, output[0].works[0].image);
  assert.notEqual(output[0].works[0].id, data.projects[0].works[0].id);
  assert.equal(JSON.stringify(output).includes("PRIVATE-UNRELEASED"), false);
});
