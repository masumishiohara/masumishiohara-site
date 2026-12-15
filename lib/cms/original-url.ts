// The dimensions are part of the original asset path, not resize parameters.
const ID = /^image-([a-f0-9]{40}-[1-9]\d*x[1-9]\d*)-(jpg|jpeg|png|webp)$/;
export const originalUrlPattern = /^https:\/\/cdn\.sanity\.io\/images\/2jvxj72p\/production\/[a-f0-9]{40}-[1-9]\d*x[1-9]\d*\.(?:jpg|jpeg|png|webp)$/;
export function publicAssetUrl(assetId: string) {
  const match = typeof assetId === "string" && ID.exec(assetId);
  if (!match) throw Error("SanityアセットIDの形式が不正です。");
  return "https://cdn.sanity.io/images/2jvxj72p/production/" + match[1] + "." + match[2];
}
