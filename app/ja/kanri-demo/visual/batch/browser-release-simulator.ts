/**
 * Browser-only publication rehearsal. Does NOT fetch, upload, or modify Sanity.
 * Complete immutable catalogs and the active pointer commit in one IndexedDB
 * transaction. Abort/failure/concurrent tabs leave the old pointer untouched.
 */
import { all, validate, type Catalog, type Library } from "./catalog";
const DB = "ms-gallery-release-rehearsal-v1";
type Snapshot = {
  hash: string; savedAt: string; projectCount: number;
  workCount: number; json: string;
};
export type SimPointer = {
  rev: string; active: string | null; previous: string | null;
  changedAt: string;
};
export type SimulationState = {
  pointer: SimPointer | null;
  releaseCount: number;
};
const nil = { pointer:null, releaseCount:0 };
function open() {
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const q=indexedDB.open(DB,1);
    q.onupgradeneeded=()=>{
      const db=q.result;
      if(!db.objectStoreNames.contains("releases"))db.createObjectStore("releases");
      if(!db.objectStoreNames.contains("pointer"))db.createObjectStore("pointer");
    };
    q.onsuccess=()=>resolve(q.result);
    q.onerror=()=>reject(q.error??Error("テスト用保存領域を開けません。"));
    q.onblocked=()=>reject(Error("ほかのタブのテスト公開管理画面を閉じてください。"));
  });
}
function read<T>(req:IDBRequest<T>):Promise<T>{
  return new Promise((ok,fail)=>{
    req.onsuccess=()=>ok(req.result);
    req.onerror=()=>fail(req.error);
  });
}
async function hash(json:string) {
  const result=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(json));
  return [...new Uint8Array(result)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
async function inspect(snapshot:Snapshot,library:Library):Promise<Catalog>{
  if(!snapshot||typeof snapshot.json!=="string"||
    snapshot.json.length>2_000_000||
    snapshot.hash!==await hash(snapshot.json))
    throw Error("テスト公開版のSHA-256が一致しません。");
  let parsed:Catalog;
  try{parsed=JSON.parse(snapshot.json);}
  catch{throw Error("テスト公開版を読み込めません。");}
  if(!parsed||!Array.isArray(parsed.projects)||
    parsed.projects.length!==snapshot.projectCount||
    all(parsed).length!==snapshot.workCount)
    throw Error("テスト公開版の作品数が一致しません。");
  const issues=validate(parsed,library).errors;
  if(issues.length)throw Error(issues[0]);
  return parsed;
}
export async function readSimulation():Promise<SimulationState> {
  const db=await open();
  try{
    const tx=db.transaction(["pointer","releases"],"readonly");
    const [pointer,keys]=await Promise.all([
      read<SimPointer|undefined>(tx.objectStore("pointer").get("active")),
      read(tx.objectStore("releases").getAllKeys()),
    ]);
    return {pointer:pointer??null,releaseCount:keys.length};
  }finally{db.close();}
}
async function transact(
  expectedRev:string|null, snapshot:Snapshot|null, target:string|null,
  previous:string|null, injectFailure:boolean,
):Promise<SimulationState>{
  const db=await open();
  try{
    await new Promise<void>((ok,fail)=>{
      const tx=db.transaction(["releases","pointer"],"readwrite");
      const ptr=tx.objectStore("pointer"),releases=tx.objectStore("releases");
      let cause="テスト公開を保存できません。ディスク容量をご確認ください。";
      const q=ptr.get("active");
      q.onsuccess=()=>{
        const old=q.result as SimPointer|undefined;
        if((old?.rev??null)!==expectedRev){
          cause="別タブでテスト公開版が変更されました。再読込してください。";
          tx.abort();return;
        }
        if(snapshot)releases.put(snapshot,snapshot.hash);
        if(injectFailure){
          cause="意図的に途中失敗を再現しました。テスト公開版は変わりません。";
          tx.abort();return;
        }
        ptr.put({rev:crypto.randomUUID(),active:target,
          previous,changedAt:new Date().toISOString()} satisfies SimPointer,"active");
      };
      tx.oncomplete=()=>ok();
      tx.onabort=()=>fail(Error(cause));
      tx.onerror=()=>{};
    });
    return await readSimulation();
  }finally{db.close();}
}
/** Stable SHA is the simulated release id. No original file is serialized. */
export async function simulatePublication(
  catalog:Catalog, library:Library, expectedRev:string|null,
  injectFailure=false,
):Promise<SimulationState> {
  const issues=validate(catalog,library).errors;
  if(issues.length)throw Error(issues[0]);
  const json=JSON.stringify(catalog);
  if(json.length>2_000_000)throw Error("公開対象が2MBを超えています。");
  const id=await hash(json);
  const current=await readSimulation();
  if(current.pointer?.active===id)throw Error("同じ内容は既にテスト公開されています。");
  const snapshot:Snapshot={hash:id,json,savedAt:new Date().toISOString(),
    projectCount:catalog.projects.length,workCount:all(catalog).length};
  await inspect(snapshot,library);
  return transact(expectedRev,snapshot,id,current.pointer?.active??null,injectFailure);
}
/** Restore only the direct predecessor, never an arbitrary unverified version. */
export async function restorePreviousSimulation(
  expectedRev:string|null,library:Library,injectFailure=false,
):Promise<SimulationState>{
  const db=await open();
  let pointer:SimPointer|null=null;
  let previous:Snapshot|undefined;
  try{
    const tx=db.transaction(["pointer","releases"],"readonly");
    pointer=(await read<SimPointer|undefined>(
      tx.objectStore("pointer").get("active")))??null;
    if(pointer?.previous)
      previous=await read<Snapshot|undefined>(
        tx.objectStore("releases").get(pointer.previous));
  }finally{db.close();}
  if(!pointer)throw Error("復元対象のテスト公開版がありません。");
  if(pointer.previous) {
    if(!previous)throw Error("復元先のスナップショットがありません。");
    await inspect(previous,library);
  }
  return transact(expectedRev,null,pointer.previous,pointer.active,injectFailure);
}
