"use client";

import { botanicalFields } from "./botanical";
import { useEffect,useMemo,useRef,useState } from "react";
import { approvedInput } from "../../../../../lib/cms/approved-input";
import { publicAssetUrl } from "../../../../../lib/cms/original-url";
import { all,validate,type Catalog,type Library } from "./catalog";
import {
  directUploadsPossible,readApprovedAssetReceipts,uploadApprovedOriginals,
} from "./owner-approved-assets";
import type { CmsAssetMap } from "../../../../../lib/cms/stage-plan";
import styles from "./batch.module.css";

type Gate={
  productionWritesEnabled:boolean;liveSource?:string;deploymentCommit?:string;
  currentReleaseId?:string|null;previousReleaseId?:string|null;
  revision?:string|null;
};
async function approvedDigest(catalog:Catalog,map:CmsAssetMap) {
  // Must mirror the immutable server projection exactly.
  const {catalog:projected} = approvedInput(catalog,map);
  for (const p of projected.projects) {
    for (const work of p.works) {
      if (work.image.startsWith("local:")) {
        if (map[work.image]?.sha256!==work.image.slice(6))
          throw Error("未照合の写真があります。先に承認済みの原本をアップロードしてください。");
        work.image=publicAssetUrl(map[work.image].assetId);
      }
    }
    p.heroImage=p.works[0].image;
  }
  const json=JSON.stringify(projected);
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(json));
  return [...new Uint8Array(digest)].map((n)=>n.toString(16).padStart(2,"0")).join("");
}
export default function ProductionReleasePanel({
  catalog,library,dirty,saved,reviewed,backedUp,commit,
}:{
  catalog:Catalog;library:Library;dirty:boolean;saved:boolean;
  reviewed:boolean;backedUp:boolean;commit:string;
}) {
  const approvalEpoch=useRef(0);
  const [gate,setGate]=useState<Gate|null>(null);
  const deploymentMatches=gate?.productionWritesEnabled===true &&
    /^[a-f0-9]{40}$/.test(commit) && gate.deploymentCommit===commit;
  const [map,setMap]=useState<CmsAssetMap>({});
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [done,setDone]=useState([0,0]);
  const [consent,setConsent]=useState(false);
  const [backupAcknowledged,setBackupAcknowledged]=useState(false);
  const [digest,setDigest]=useState("");
  const [approvedCatalog,setApprovedCatalog]=useState<Catalog|null>(null);
  const [typed,setTyped]=useState("");
  const [restorePhrase,setRestorePhrase]=useState("");
  const missing=useMemo(()=>{
    const local=new Set([
      ...all(catalog).filter(w=>!w.hidden).map(w=>w.image),
    ].filter(k=>k.startsWith("local:")));
    return [...local].filter(k=>!map[k]||map[k].sha256!==k.slice(6));
  },[catalog,map]);
  const privateMetadata=all(catalog).some(w=>w.bookImage||w.metadataReviewStatus||botanicalFields.some(key=>w[key]));
  const safeToReview=!privateMetadata&&!dirty&&saved&&reviewed&&backedUp&&
    backupAcknowledged&&!validate(catalog,library).errors.length;
  useEffect(()=>{
    let active=true;
    Promise.all([
      fetch("/api/owner/cms/release",{cache:"no-store",credentials:"same-origin"}).then(r=>r.json()),
      readApprovedAssetReceipts(),
    ]).then(([status,assets])=>{
      if(active){setGate(status);setMap(assets);}
    }).catch(()=>{if(active)setNotice("公開設定または画像記録を読めません。");});
    return()=>{active=false;};
  },[]);
  useEffect(()=>{
    setDigest("");setApprovedCatalog(null);setTyped("");setConsent(false);setBackupAcknowledged(false);
  },[catalog,backedUp]);
  // Invalidate in-flight preflight checks on edit, logout or revoked consent.
  useEffect(()=>()=>{ approvalEpoch.current++; },
    [catalog,reviewed,backedUp,backupAcknowledged,consent]);

  async function refreshGate(receipt?: { id: string | null; rev: string }){
    const response=await fetch("/api/owner/cms/release",{
      cache:"no-store",credentials:"same-origin",redirect:"error",signal:AbortSignal.timeout(15000),
    });
    if(!response.ok)throw Error("公開ポインタを確認できません。");
    const updated=await response.json() as Gate;

    if (!updated.productionWritesEnabled || updated.deploymentCommit!==commit)
      throw Error("管理画面と公開サーバーの版が一致しません。ページを再読み込みしてください。");
    if (receipt) {
      if (!receipt.rev || updated.revision !== receipt.rev ||
          updated.currentReleaseId !== receipt.id ||
          updated.previousReleaseId !== gate?.currentReleaseId)
        throw Error("切替後の状態を確認できません。再送せず再読み込みしてください。");
      setGate(updated);
      return updated;
    }
    if (!gate || gate.revision !== updated.revision ||
        gate.currentReleaseId !== updated.currentReleaseId ||
        gate.previousReleaseId !== updated.previousReleaseId) {
      setConsent(false);setDigest("");setTyped("");setRestorePhrase("");
      throw Error("公開状態が変わりました。ページを再読み込みし、対象版を確認してください。");
    }
    return updated;
  }
  async function run(action:()=>Promise<void>){
    if(busy)return;
    setBusy(true);
    try{await action();}
    catch(error){
      setConsent(false);setTyped("");setDigest("");setRestorePhrase("");
      setNotice((error instanceof Error?error.message:"処理に失敗しました。")+
        " 操作を繰り返す前に公開状態を再確認してください。");
    }
    finally{setBusy(false);}
  }
  async function upload(){
    await run(async()=>{
      if(!gate?.productionWritesEnabled||!directUploadsPossible||!safeToReview||!consent)
        throw Error("所有者の本番公開承認を確認できません。");
      const epoch=approvalEpoch.current;
      const beforeUpload=async()=>{
        await refreshGate();
        if (approvalEpoch.current!==epoch)
          throw Error("承認対象が変わったため、以降の送信を停止しました。");
      };
      // Never transmit draft/asset bytes from unapproved editing sessions.
      const result=await uploadApprovedOriginals({
        catalog,library,approval:consent,beforeUpload,
        progress:(n,total,text)=>{setDone([n,total]);setNotice(text);},
      });
      setMap(result);
      setNotice("承認済み原本の照合を完了しました。Sanityのアセットは公開状態です。");
    });
  }
  async function prepare(){
    await run(async()=>{
      if(!gate?.productionWritesEnabled||!safeToReview||!consent||missing.length)
        throw Error("バックアップ・全ページ確認・画像照合・明示的な承認が不足しています。");
      const sha=await approvedDigest(catalog,map);
      await refreshGate();
      setDigest(sha);setTyped("");setApprovedCatalog(catalog);
      setNotice("公開候補の指紋を作成しました。最後の8桁を入力してから公開できます。");
    });
  }
  async function publish(){
    await run(async()=>{
      if(!gate?.productionWritesEnabled||!safeToReview||!consent||
        approvedCatalog!==catalog||!digest||typed!==digest.slice(-8)||missing.length)
        throw Error("承認対象が変わったか、最終承認が不足しています。");
      const epoch=approvalEpoch.current;
      const current=await refreshGate();
      if(approvalEpoch.current!==epoch) throw Error("承認内容を再確認してください。");
      setNotice("現在の公開サイトを変更する直前の原子性検証中…");
      const res=await fetch("/api/owner/cms/release",{
        method:"POST",credentials:"same-origin",
        headers:{"Content-Type":"application/json",
          "x-cms-owner-approval":"I-approved-this-exact-release"},
        body:JSON.stringify({
          action:"publish",...approvedInput(catalog,map),
          expectedRevision:current.revision??null,
          approvedSha256:digest,ownerConfirmation:"publish-exact-revision",
          backupConfirmed:true,siteCommit:commit,
        }),
      });
      const body=await res.json();
      if(!res.ok)throw Error(body.error||"公開できませんでした。");
      await refreshGate({id:"cms.release.v1."+digest,rev:body.pointerRevision});
      setNotice("所有者が承認した公開版へ切り替えました。作品の公開ページを確認してください。");
      setDigest("");setTyped("");setConsent(false);setRestorePhrase("");
    });
  }
  async function undo(){
    await run(async()=>{
      if(!gate?.productionWritesEnabled||
        restorePhrase!=="直前の版へ戻す"||
        !gate.currentReleaseId)
        throw Error("直前の公開版へ戻すことを明示的に確認してください。");
      const epoch=approvalEpoch.current;
      const current=await refreshGate();
      if(approvalEpoch.current!==epoch) throw Error("復元対象を再確認してください。");
      const res=await fetch("/api/owner/cms/release",{
        method:"POST",credentials:"same-origin",
        headers:{"Content-Type":"application/json",
          "x-cms-owner-approval":"I-approved-this-exact-release"},
        body:JSON.stringify({
          action:"restore",expectedRevision:current.revision??null,
          targetReleaseId:current.previousReleaseId??null,
          ownerConfirmation:"restore-exact-revision",siteCommit:commit,
        }),
      });
      const result=await res.json();
      if(!res.ok)throw Error(result.error||"復元できませんでした。");
      await refreshGate({id:current.previousReleaseId??null,rev:result.pointerRevision});
      setRestorePhrase("");setDigest("");setConsent(false);setTyped("");
      setNotice("直前の公開版を復元しました。画像原本は削除していません。");
    });
  }
  return (
    <fieldset data-testid="production-release-gate" disabled={busy}
      aria-label="正式公開と復元">
      <legend>正式公開・復元（所有者が最終承認した後のみ）</legend>
      {privateMetadata&&<p>写真集・植物情報を含む下書きは非公開専用です。</p>}
      <p><strong>本番サイトには現在何も反映しません。</strong>
        保存と暗号化バックアップ、全ページでの目視確認が完了するまで公開できません。</p>
      <p data-testid="live-release-status">
        {deploymentMatches
          ? "所有者の公開モードが有効です。現在の公開版："+(gate?.currentReleaseId??"既存静的サイト")
          : gate?.productionWritesEnabled
            ? "管理画面と公開サーバーのバージョンが異なります。再読み込みが必要です。"
            : "本番公開は禁止されています（所有者の最終承認待ち）。"}
      </p>
      {deploymentMatches && (
        <>
          <p>注意：Sanity Freeは公開データセットです。<strong>画像アップロード時点で、
            公開用画像URLは第三者から参照可能になります。</strong></p>
          <p>今回の掲載対象 {all(catalog).filter(w=>!w.hidden).length} 点 ／ 公開後の復旧先 {gate.currentReleaseId??"既存静的サイト"}</p>
          <p>未アップロードの新しい画像：{missing.length}点</p>
          <label>
            <input type="checkbox" checked={backupAcknowledged}
              onChange={e=>setBackupAcknowledged(e.target.checked)} />
            暗号化バックアップファイルを端末に保存し、実際に存在することを確認した
          </label>
          <label>
            <input type="checkbox" checked={consent}
              onChange={e=>setConsent(e.target.checked)} />
            掲載内容をすべて確認し、公開対象画像をSanityに置いてよいと承認する
          </label>
          <div className={styles.toolbar}>
            <button data-testid="upload-approved-assets"
              disabled={!directUploadsPossible||!safeToReview||!consent||!missing.length}
              onClick={upload}>承認済みの画像原本を直接アップロード</button>
            <button data-testid="prepare-production-release"
              disabled={!safeToReview||!consent||!!missing.length}
              onClick={prepare}>正式公開の指紋を計算</button>
          </div>
          {done[1]>0&&<p>{done[0]} / {done[1]} 点</p>}
          {digest&&approvedCatalog===catalog&&(
            <div>
              <p>承認対象 SHA-256：<code>{digest}</code></p>
              <label>
                最終確認としてSHA-256の最後の8桁を入力
                <input aria-label="公開版ハッシュの最後の8桁" value={typed}
                  onChange={e=>setTyped(e.target.value)} />
              </label>
              <button data-testid="publish-production"
                disabled={!safeToReview||typed!==digest.slice(-8)}
                onClick={publish}>この内容をSanity productionに正式公開する</button>
            </div>
          )}
          {gate.currentReleaseId&&(
            <div>
              <p>復元対象 {gate.previousReleaseId??"既存静的サイト"}</p>
              <p>直前の公開版に戻す場合のみ、次の確認語を入力：直前の版へ戻す</p>
              <input aria-label="正式公開を復元する確認語" value={restorePhrase}
                onChange={e=>setRestorePhrase(e.target.value)} />
              <button data-testid="rollback-production"
                disabled={restorePhrase!=="直前の版へ戻す"}
                onClick={undo}>Sanityの直前の公開版へ復元</button>
            </div>
          )}
        </>
      )}
      <p role="status">{notice}</p>
      <small>本番公開・Sanityデータセットへの書込みは、デプロイ・認証・
        所有者承認・別のサーバー側公開スイッチがすべて揃うまで実行できません。
        Sanityのログインセッションによる直接アップロードはCORS設定も必要です。
      </small>
    </fieldset>
  );
}
