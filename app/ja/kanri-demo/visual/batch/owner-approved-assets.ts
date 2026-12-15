/**
 * AFTER PUBLICATION APPROVAL ONLY: direct browser -> Sanity upload using the
 * signed-in owner's Sanity session. No API token in JS; no Vercel 4.5MB proxy.
 * Requires exact canonical CORS origin with credentials allowed in Sanity.
 * This module never runs during editing, previews, offline tests or backups.
 */
import { createClient } from "next-sanity";
import { all, digest, type Catalog, type Library } from "./catalog";
import type { CmsAssetMap, CmsImageAsset } from "../../../../../lib/cms/stage-plan";

export const directUploadsPossible =
  process.env.NEXT_PUBLIC_CMS_SANITY_DIRECT_ASSETS === "owner-approved";
const NAME = "ms-cms-approved-image-receipts-v1";
type ReturnedImage = {
  _id:string; _type:string; sha1hash?:string; size?:number;
  mimeType?:string;
  metadata?:{dimensions?:{width?:number;height?:number}};
};
type UploadClient = {
  assets: {
    upload(type:"image",file:Blob,options:{filename:string;timeout:number}):Promise<ReturnedImage>;
  };
};
function open() {
  return new Promise<IDBDatabase>((ok,fail)=>{
    const request=indexedDB.open(NAME,1);
    request.onupgradeneeded=()=>request.result.createObjectStore("receipts");
    request.onsuccess=()=>ok(request.result);
    request.onerror=()=>fail(request.error);
  });
}
function byteHash(bytes:ArrayBuffer) {
  return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
async function sha1(file:Blob) {
  return byteHash(await crypto.subtle.digest("SHA-1",await file.arrayBuffer()));
}
async function saveReceipt(key:string,receipt:CmsImageAsset){
  const db=await open();
  try{
    await new Promise<void>((ok,fail)=>{
      const tx=db.transaction("receipts","readwrite");
      tx.objectStore("receipts").put(receipt,key);
      tx.oncomplete=()=>ok();
      tx.onerror=()=>fail(tx.error);
      tx.onabort=()=>fail(Error("画像登録結果を端末に保存できませんでした。"));
    });
  }finally{db.close();}
}
export async function readApprovedAssetReceipts():Promise<CmsAssetMap>{
  const db=await open();
  try{
    const tx=db.transaction("receipts","readonly");
    const store=tx.objectStore("receipts");
    const [keys,values]=await Promise.all([
      new Promise<IDBValidKey[]>((ok,fail)=>{
        const q=store.getAllKeys();q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);
      }),
      new Promise<CmsImageAsset[]>((ok,fail)=>{
        const q=store.getAll();q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);
      }),
    ]);
    const map:CmsAssetMap={};
    keys.forEach((key,i)=>{map[String(key)]=values[i];});
    return map;
  }finally{db.close();}
}
function verifyReturned(
  file:Blob, key:string,sha1hash:string,
  asset:ReturnedImage, expectedWidth:number,expectedHeight:number,
):CmsImageAsset{
  if(!asset||asset._type!=="sanity.imageAsset"||
    !/^image-[a-f0-9]{40}-\d+x\d+-(jpg|jpeg|png|webp)$/.test(asset._id)||
    !asset._id.startsWith("image-"+sha1hash+"-")||
    asset.sha1hash!==sha1hash||asset.size!==file.size||
    asset.mimeType!==file.type||
    asset.metadata?.dimensions?.width!==expectedWidth||
    asset.metadata?.dimensions?.height!==expectedHeight)
    throw Error("Sanityへのアップロード結果が原本画像と一致しません。");
  return {
    assetId:asset._id,sha256:key.slice(6),sha1hash,
    size:file.size,width:expectedWidth,height:expectedHeight,
  };
}
/**
 * This function may upload content to a PUBLIC Sanity dataset.
 * Caller MUST present explicit final approval and require the real flag.
 * Test clients can be injected only by tests, never by the UI.
 */
export async function uploadApprovedOriginals({
  catalog,library,approval,beforeUpload,progress,testClient,
}: {
  catalog:Catalog;library:Library;
  approval:boolean;
  beforeUpload:()=>Promise<void>;
  progress?:(current:number,total:number,status:string)=>void;
  testClient?:UploadClient;
}):Promise<CmsAssetMap>{
  if(!approval)throw Error("写真を公開してよいという明示的な承認が必要です。");
  if(!testClient &&
    (!directUploadsPossible ||
     typeof window==="undefined" ||
     window.location.origin!=="https://www.masumishiohara.com"))
    throw Error("所有者の本番公開承認までSanityへのアップロードは禁止されています。");
  const client=testClient??createClient({
    projectId:"2jvxj72p",dataset:"production",
    apiVersion:"2026-03-01",
    useCdn:false,withCredentials:true,
    // Deliberately no token: credentialed Sanity owner session only.
  });
  // The public release intentionally strips hidden works; never upload them.
  const keys=[...new Set(all(catalog).filter(w=>!w.hidden)
    .map(w=>w.image).filter(k=>k.startsWith("local:")))];
  if(keys.length>2000)throw Error("アップロード対象が多すぎます。");
  const stored=await readApprovedAssetReceipts();
  // A late corrupt file must block the entire batch before any public bytes leave.
  const checked = new Map<string, {file:Blob;width:number;height:number;hash:string}>();
  for(const key of keys){
    const a=library[key];
    if(!a?.file||!Number.isInteger(a.width)||!Number.isInteger(a.height))
      throw Error("この端末に元画像がありません: "+key.slice(0,18));
    if(a.file.size<=0||a.file.size>32*1024*1024)
      throw Error("元画像のサイズが安全上限を超えています。画像は勝手に縮小しません。");
    if(await digest(a.file)!==key.slice(6))
      throw Error("写真原本のSHA-256が一致しません: "+key.slice(0,18));
    if(a.width<1 || a.height<1 || !/^image\/(jpeg|png|webp)$/.test(a.file.type))
      throw Error("画像の形式か寸法が不正です。");
    checked.set(key,{file:a.file,width:a.width,height:a.height,hash:await sha1(a.file)});
  }
  let index=0;
  for(const [key,a] of checked){
    index++;
    // Already uploaded originals may be reused, not reuploaded.
    const existing=stored[key];
    if(existing && existing.sha256===key.slice(6) &&
      existing.size===a.file.size &&
      existing.width===a.width &&
      existing.height===a.height &&
      existing.sha1hash===a.hash &&
      existing.assetId==="image-"+a.hash+"-"+a.width+"x"+a.height+"-"+
        (a.file.type==="image/jpeg"?"jpg":a.file.type.slice(6))) {
      progress?.(index,keys.length,"検証済み画像を再利用");
      continue;
    }
    // Preflight hashing and earlier transfers may take minutes. Recheck
    // authorization and deployment immediately before each public transfer.
    await beforeUpload();
    progress?.(index,keys.length,"承認済み原本をSanityへ直接送信中");
    const result=await client.assets.upload("image",a.file,{
      timeout:120_000,
      filename:"masumi-"+key.slice(6,20)+
        (a.file.type==="image/png"?".png":
          a.file.type==="image/webp"?".webp":".jpg"),
    });
    const receipt=verifyReturned(a.file,key,a.hash,
      result,a.width,a.height);
    await saveReceipt(key,receipt);
    stored[key]=receipt;
    progress?.(index,keys.length,"元画像を検証し送信記録を保存");
  }
  return stored;
}
