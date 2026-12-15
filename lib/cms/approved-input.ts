import type { CmsCatalog, CmsAssetMap } from "./stage-plan";

// Use the same allowlist at both ends of the publish request. Never include
// unrelated receipts, the original filename, hidden works or internal notes.
export function approvedInput(input: CmsCatalog, receipts: CmsAssetMap) {
  const assetMap: CmsAssetMap = {};
  const projects = input.projects.flatMap(p => {
    const works = p.works.filter(w => !w.hidden).map(w => {
      const image = w.image;
      if (image.startsWith("local:") && receipts[image]) {
        const { assetId, sha256, sha1hash, size, width, height } = receipts[image];
        assetMap[image] = { assetId, sha256, sha1hash, size, width, height };
      }
      const { id, title, titleJa, statement, commentJa, alt, altJa, captionFor, reuse } = w;
      return { id, title, titleJa, statement, commentJa, alt, altJa, captionFor, reuse, image };
    });
    if (!works.length) return [];
    const { slug, code, title, jp, statement, descriptionJa } = p;
    return [{ slug, code, title, jp, statement, descriptionJa, heroImage:works[0].image, works }];
  });
  const text = Object.fromEntries(Object.entries(input.text).map(([path, edits]) => [
    path, Object.fromEntries(Object.entries(edits).map(([key, {from, to}]) => [key, {from, to}]))
  ]));
  return { catalog: { projects, text }, assetMap };
}
