/**
 * Check the Sanity-created, published image asset documents before switching
 * the live pointer. No file bytes are uploaded here: the owner uploads them
 * directly through a signed-in Sanity session only AFTER approving publicity.
 * This guard does NOT authorize uploads or publication.
 */
import type { CmsCatalog, CmsAssetMap } from "./stage-plan";
const LOCAL = /^local:[a-f0-9]{64}$/;
const ASSET = /^image-([a-f0-9]{40})-(\d+)x(\d+)-(jpg|jpeg|png|webp)$/;
export type SanityImageAssetRecord = {
  _id: string; _type: "sanity.imageAsset";
  sha1hash?: string; size?: number;
  mimeType?: string;
  metadata?: { dimensions?: { width?: number; height?: number } };
};
export type AssetMetadataReader = (id:string)=>Promise<SanityImageAssetRecord|null>;

export async function assertOwnerApprovedAssets(
  catalog:CmsCatalog,map:CmsAssetMap,
  readDocument:AssetMetadataReader,
) {
  const keys = new Set<string>();
  for (const p of catalog.projects) {
    // Hidden/unpublished photos never belong in the public transfer plan.
    for (const w of p.works)
      if (!w.hidden && LOCAL.test(w.image)) keys.add(w.image);
  }
  if (keys.size > 2000)throw Error("公開対象の画像が多すぎます。");
  const ids = new Map<string,string>();
  const ordered=[...keys];
  let cursor=0;
  async function worker(){
    while(cursor<ordered.length){
      const key=ordered[cursor++];
      const signed=map[key];
      const match=typeof signed?.assetId==="string" && ASSET.exec(signed.assetId);
      if(!match||signed.sha256!==key.slice(6)||
        signed.sha1hash!==match[1]||
        !Number.isInteger(signed.size)||(signed.size??0)<=0||(signed.size??0)>32*1024*1024||
        !Number.isInteger(signed.width)||signed.width!==Number(match[2])||
        !Number.isInteger(signed.height)||signed.height!==Number(match[3]))
        throw Error("元画像とSanityアセットの照合情報が不足しています: "+key.slice(0,18));
      if(ids.has(signed.assetId)&&ids.get(signed.assetId)!==key)
        throw Error("別の元画像が同じSanityアセットに対応しています。");
      ids.set(signed.assetId,key);
      const asset=await readDocument(signed.assetId);
      if(!asset||asset._type!=="sanity.imageAsset"||
        asset._id!==signed.assetId||
        asset.sha1hash!==signed.sha1hash||
        asset.size!==signed.size||
        asset.metadata?.dimensions?.width!==signed.width||
        asset.metadata?.dimensions?.height!==signed.height)
        throw Error("Sanity上の元画像と承認済みの画像が一致しません。");
    }
  }
  const results=await Promise.allSettled(Array.from({length:Math.min(4,Math.max(1,ordered.length))},()=>worker()));
  const failure=results.find((r)=>r.status==="rejected");
  if(failure?.status==="rejected")throw failure.reason;
  return {verified:keys.size};
}
