import { test } from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyPageCopyTree } from "../lib/cms/page-copy-transform.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { workSeries } from "../app/work-series-data.ts";
import {
  prepareImmutableRelease, openVerifiedRelease, LIVE_POINTER_ID,
} from "../lib/cms/release-manifest.ts";
import { promoteRelease, rollbackRelease } from "../lib/cms/release-service.ts";
import { assertOwnerApprovedAssets } from "../lib/cms/approved-asset-check.ts";

const inventory = JSON.parse(readFileSync(new URL(
  "../app/ja/kanri-demo/visual/batch/inventory.json", import.meta.url), "utf8"));
const originalIds = workSeries.flatMap(p => p.works.map(w => w.id));
const context = { staticImages:inventory, originalIds };
function baseline() {
  return {
    projects:workSeries.map(p=>({
      ...p,works:p.works.map(w=>({...w,captionFor:w.id})),
    })),text:{},
  };
}
function release(c=baseline(),assetMap={}) {
  return prepareImmutableRelease({
    catalog:c,assetMap,staticImages:inventory,originalIds,
    at:"2026-12-14T00:00:00.000Z",
  });
}
class MemoryRepo {
  current = null;
  docs = new Map();
  generation = 0;
  broken = false;
  async pointer() {return structuredClone(this.current);}
  async snapshot(id) {return structuredClone(this.docs.get(id)??null);}
  async commitAtomically(doc,expected,nextId,previousId,now) {
    if((this.current?._rev??null)!==expected)throw Error("stale revision");
    if(this.broken){this.broken=false;throw Error("injected transaction failure");}
    const upcoming = new Map(this.docs);
    if(doc){
      if(upcoming.has(doc._id) &&
        upcoming.get(doc._id).catalogJson!==doc.catalogJson) throw Error("collision");
      upcoming.set(doc._id,structuredClone(doc));
    }
    // This is the atomic publication boundary. No partially updated pointer.
    const pointer = {
      _id:LIVE_POINTER_ID,_type:"cmsLivePointer",
      releaseId:nextId,previousReleaseId:previousId,
      updatedAt:now,_rev:"rev-"+(++this.generation),
    };
    this.docs=upcoming;
    this.current=pointer;
    return structuredClone(pointer);
  }
}
test("original 12 projects and all 178 photographs round-trip into one immutable checked release",()=>{
  const c=baseline(),snapshot=release(c);
  assert.equal(c.projects.length,12);
  assert.equal(originalIds.length,178);
  assert.equal(snapshot.projectCount,12);
  assert.equal(snapshot.workCount,178);
  assert.match(snapshot._id,/^cms\.release\.v1\.[a-f0-9]{64}$/);
  assert.deepEqual(openVerifiedRelease(snapshot,inventory,originalIds),c);
  assert.ok(!snapshot.catalogJson.includes("local:"));
  assert.ok(!snapshot.catalogJson.includes("drafts."));
});
test("100 new works require content-hash verified, explicitly approved external assets",()=>{
  const c=baseline();
  const uploads={};
  const photos=[];
  for(let n=0;n<100;n++){
    const sha=n.toString(16).padStart(64,"0");
    const key="local:"+sha;
    const id="MS-QA-"+String(n+1).padStart(3,"0");
    photos.push({id,title:"Synthetic "+id,statement:"QA only",
      image:key,captionFor:id});
    uploads[key]={sha256:sha,assetId:"image-"+sha.slice(-40)+"-1200x900-jpg"};
  }
  c.projects.push({...c.projects[0],slug:"qa-test-new-series",
    code:"MS-QA",title:"Synthetic test",heroImage:photos[0].image,
    works:photos});
  assert.throws(()=>release(c),/未承認または未照合/);
  const snapshot=release(c,uploads);
  assert.equal(snapshot.workCount,278);
  const output=openVerifiedRelease(snapshot,inventory,originalIds);
  assert.equal(output.projects.at(-1).works.length,100);
  assert.equal(output.projects.at(-1).works[0].image,
    "https://cdn.sanity.io/images/2jvxj72p/production/"+"0".repeat(40)+"-1200x900.jpg");
  assert.ok(!snapshot.catalogJson.includes("local:"));
});
test("a single publication pointer atomically switches the complete version and can restore initial static site",async()=>{
  const repo=new MemoryRepo(),c=baseline();
  const a=release(c),b=release({...c,text:{"/about":{"12":{from:"Old",to:"New"}}}});
  const first=await promoteRelease(repo,context,{
    snapshot:a,expectedRevision:null,approvedSha256:a.catalogSha256,
    ownerConfirmation:"publish-exact-revision",
  });
  assert.equal(repo.current.releaseId,a._id);
  assert.equal(repo.docs.size,1);
  assert.equal(first.previousReleaseId,null);
  repo.broken=true;
  await assert.rejects(()=>promoteRelease(repo,context,{
    snapshot:b,expectedRevision:repo.current._rev,
    approvedSha256:b.catalogSha256,ownerConfirmation:"publish-exact-revision",
  }),/injected transaction/);
  assert.equal(repo.current.releaseId,a._id);
  assert.equal(repo.docs.size,1);
  await assert.rejects(()=>promoteRelease(repo,context,{
    snapshot:b,expectedRevision:"rev-stale",
    approvedSha256:b.catalogSha256,ownerConfirmation:"publish-exact-revision",
  }),/別の管理画面/);
  const promoted=await promoteRelease(repo,context,{
    snapshot:b,expectedRevision:repo.current._rev,
    approvedSha256:b.catalogSha256,ownerConfirmation:"publish-exact-revision",
  });
  assert.equal(repo.current.releaseId,b._id);
  assert.equal(repo.current.previousReleaseId,a._id);
  assert.equal(promoted.previousReleaseId,a._id);
  const rolledBack=await rollbackRelease(repo,context,{
    targetReleaseId:a._id,expectedRevision:repo.current._rev,
    ownerConfirmation:"restore-exact-revision",
  });
  assert.equal(rolledBack.currentReleaseId,a._id);
  assert.equal(repo.current.previousReleaseId,b._id);
  await rollbackRelease(repo,context,{
    targetReleaseId:b._id,expectedRevision:repo.current._rev,
    ownerConfirmation:"restore-exact-revision",
  });
  assert.equal(repo.current.releaseId,b._id);
});
test("missing work ID, duplicate image, incorrect caption reference and unapproved URL all fail closed",()=>{
  const c=baseline();
  c.projects[0].works[0].captionFor="MS-OTHER-999";
  assert.throws(()=>release(c),/対応が不正/);
  c.projects[0].works[0].captionFor=c.projects[0].works[0].id;
  c.projects[0].works[1].image=c.projects[0].works[0].image;
  assert.throws(()=>release(c),/画像重複/);
  c.projects[0].works[1].image="https://attacker.example/photos.jpg";
  assert.throws(()=>release(c),/参照形式/);
  c.projects[0].works.splice(1,1);
  assert.throws(()=>release(c),/既存の作品ID/);
});
test("modification of immutable catalog after signing is rejected",()=>{
  const doc=release();
  const evil={...doc,catalogJson:doc.catalogJson.replace("Canvas Botanical Studies","Different title")};
  assert.throws(()=>openVerifiedRelease(evil,inventory,originalIds),/SHA-256/);
  const wrong={...doc,catalogSha256:"a".repeat(64)};
  assert.throws(()=>openVerifiedRelease(wrong,inventory,originalIds),/SHA-256/);
});
test("publish cannot occur without exact digest confirmation and cannot roll back to an arbitrary release",async()=>{
  const repo=new MemoryRepo(),doc=release();
  await assert.rejects(()=>promoteRelease(repo,context,{
    snapshot:doc,expectedRevision:null,approvedSha256:"b".repeat(64),
    ownerConfirmation:"publish-exact-revision",
  }),/明示的な承認/);
  assert.equal(repo.docs.size,0);
  const accepted=await promoteRelease(repo,context,{
    snapshot:doc,expectedRevision:null,approvedSha256:doc.catalogSha256,
    ownerConfirmation:"publish-exact-revision",
  });
  assert.equal(accepted.pointerRevision,"rev-1");
  await assert.rejects(()=>rollbackRelease(repo,context,{
    targetReleaseId:"cms.release.v1."+"f".repeat(64),
    expectedRevision:"rev-1",ownerConfirmation:"restore-exact-revision",
  }),/直前の公開版以外/);
  await rollbackRelease(repo,context,{
    targetReleaseId:null,
    expectedRevision:"rev-1",ownerConfirmation:"restore-exact-revision",
  });
  assert.equal(repo.current.releaseId,null);
});

test("new unpublished work and its unapproved photograph are omitted from public snapshots",()=>{
  const c=baseline();
  const id="MS-CS-999",sha="a".repeat(64);
  c.projects[0].works.push({
    id,title:"PRIVATE-UNPUBLISHED-PHOTO-TITLE",
    statement:"PRIVATE-UNPUBLISHED-STORY",
    image:"local:"+sha,captionFor:id,hidden:true,
  });
  const doc=release(c);
  assert.equal(doc.workCount,178);
  assert.ok(!doc.catalogJson.includes("PRIVATE-UNPUBLISHED"));
  assert.ok(!doc.catalogJson.includes("local:"));
  assert.ok(!doc.catalogJson.includes("MS-CS-999"));
  const restored=openVerifiedRelease(doc,inventory,originalIds);
  assert.equal(restored.projects[0].works.length,47);
});
test("approved Sanity originals must have matching SHA1 ID, SHA256 receipt, byte size and dimensions",async()=>{
  const c=baseline(),sha="b".repeat(64),sha1="c".repeat(40);
  const assetId="image-"+sha1+"-1200x900-jpg";
  const id="MS-CS-999";
  c.projects[0].works.push({id,title:"Approved",statement:"QA only",
    image:"local:"+sha,captionFor:id});
  const data={
    ["local:"+sha]:{
      sha256:sha,sha1hash:sha1,size:12345,width:1200,height:900,
      assetId,
    },
  };
  let calls=0;
  const mock=async(key)=>{
    calls++;assert.equal(key,assetId);
    return {_id:assetId,_type:"sanity.imageAsset",sha1hash:sha1,
      size:12345,metadata:{dimensions:{width:1200,height:900}}};
  };
  assert.deepEqual(await assertOwnerApprovedAssets(c,data,mock),{verified:1});
  assert.equal(calls,1);
  await assert.rejects(()=>assertOwnerApprovedAssets(c,{
    ["local:"+sha]:{...data["local:"+sha],size:12346},
  },mock),/一致しません/);
  await assert.rejects(()=>assertOwnerApprovedAssets(c,{
    ["local:"+sha]:{...data["local:"+sha],sha1hash:"d".repeat(40)},
  },mock),/不足しています/);
  const secret=baseline();
  secret.projects[0].works.push({id,title:"Unpublished",statement:"Draft",
    image:"local:"+sha,captionFor:id,hidden:true});
  assert.deepEqual(await assertOwnerApprovedAssets(secret,{},async()=>{
    throw Error("A hidden work was wrongly transferred.");
  }),{verified:0});
});

test("approved top/About/Exhibitions text is SSR substituted without changing markup",()=>{
  const original=h("main",{className:"portfolioPage"},
    h("h1",null,"Original Heading"),
    h("p",{id:"text"},"Original paragraph"),
    h("span",null,"Keep this text"),
    h("a",{href:"/contact"},"Contact"));
  const revised=applyPageCopyTree(original,{
    "0":{from:"Original Heading",to:"新しい見出し"},
    "1":{from:"Original paragraph",to:"Published by the owner."},
  });
  const html=renderToStaticMarkup(revised);
  assert.match(html,/class="portfolioPage"/);
  assert.match(html,/id="text"/);
  assert.match(html,/新しい見出し/);
  assert.match(html,/Published by the owner/);
  assert.match(html,/href="\/contact"/);
  assert.match(html,/Keep this text/);
  assert.doesNotMatch(html,/Original paragraph/);
  assert.match(renderToStaticMarkup(original),/Original paragraph/);
});
test("page-copy release distinguishes repeated phrases by DOM position and rejects stale/non-leaf edits",()=>{
  const original=h("main",null,
    h("h1",null,"Same title"),h("h2",null,"Same title"),
    h("p",null,"Unedited"),h("p",null,h("em",null,"Nested text")));
  const changed=applyPageCopyTree(original,{
    "1":{from:"Same title",to:"Only the second title"},
  });
  const html=renderToStaticMarkup(changed);
  assert.match(html,/<h1>Same title<\/h1>/);
  assert.match(html,/<h2>Only the second title<\/h2>/);
  assert.throws(()=>applyPageCopyTree(original,{
    "12":{from:"Same title",to:"Out-of-range"},
  }),/文章ID/);
  assert.throws(()=>applyPageCopyTree(original,{
    "1":{from:"Missing source",to:"Text"},
  }),/元の公開内容/);
  assert.throws(()=>applyPageCopyTree(original,{
    "3":{from:"Nested text",to:"Cannot override descendants"},
  }),/元の公開内容/);
  assert.match(renderToStaticMarkup(original),/Same title/);
});

test("lost commit response, reload, failed rollback and retry preserve the last good originals", async () => {
  const repo=new MemoryRepo(), c=baseline();
  const a=release(c), b=release({...c,text:{"/contact":{"0":{from:"A",to:"B"}}}});
  const publish=snapshot=>promoteRelease(repo,context,{
    expectedRevision:repo.current?._rev??null, snapshot,
    approvedSha256:snapshot.catalogSha256,ownerConfirmation:"publish-exact-revision",
  });
  await publish(a);
  const commit=repo.commitAtomically.bind(repo);
  repo.commitAtomically=async (...args)=>{
    await commit(...args);
    throw Error("network disconnected after commit");
  };
  await assert.rejects(publish(b),/disconnected/);
  repo.commitAtomically=commit;
  const observed=await repo.pointer();
  assert.equal(observed.releaseId,b._id);
  assert.equal(observed.previousReleaseId,a._id);
  const restore=()=>rollbackRelease(repo,context,{
    expectedRevision:observed._rev, targetReleaseId:a._id,ownerConfirmation:"restore-exact-revision",
  });
  repo.docs.set(a._id,b);
  await assert.rejects(restore(),/一致しません/);
  repo.docs.set(a._id,a);
  repo.broken=true;
  await assert.rejects(restore(),/transaction failure/);
  assert.deepEqual(await repo.pointer(),observed);
  await restore();
  assert.equal(repo.current.releaseId,a._id);
  assert.equal(repo.docs.size,2);
  assert.deepEqual(await repo.snapshot(a._id),a);
  await assert.rejects(restore(),/別の管理画面/);
});

test("an invalid rollback pointer blocks promotion before a transaction",async()=>{
  const repo=new MemoryRepo(), a=release(baseline());
  repo.current={_id:LIVE_POINTER_ID,_rev:"v1",_type:"cmsLivePointer",
    releaseId:null,previousReleaseId:"not-a-release"};
  await assert.rejects(promoteRelease(repo,context,{
    expectedRevision:"v1",snapshot:a,approvedSha256:a.catalogSha256,
    ownerConfirmation:"publish-exact-revision",
  }),/不整合/);
  assert.equal(repo.docs.size,0);
});

test("local filenames, draft metadata and unrelated receipts stay on the owner device",()=>{
  const c=baseline(), original=release(c);
  c.projects[0].works[0].filename="PRIVATE-never-send.jpg";
  c.projects[0].works[0].internalNotes="PRIVATE-never-send";
  c.projects[0].works.push({id:"PRIVATE-NEW",hidden:true,image:"local:"+"8".repeat(64)});
  assert.deepEqual(release(c),original);
});

test("simultaneous promotions allow exactly one commit, failed readback never reports success", async () => {
  const repo = new MemoryRepo();
  const publish = snapshot => promoteRelease(repo, context, {
    expectedRevision: null, snapshot, approvedSha256: snapshot.catalogSha256,
    ownerConfirmation: "publish-exact-revision",
  });
  const a = release(), b = release({...baseline(), text:{"/contact":{"0":{from:"A",to:"B"}}}});
  const results = await Promise.allSettled([publish(a), publish(b)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(repo.docs.size, 1);
  const first = repo.current.releaseId;
  const snapshot = first === a._id ? b : a;
  const read = repo.snapshot.bind(repo);
  repo.snapshot = async id => {
    if (repo.current.releaseId === snapshot._id && id === snapshot._id)
      throw Error("readback timeout");
    return read(id);
  };
  await assert.rejects(promoteRelease(repo,context,{
    expectedRevision:repo.current._rev, snapshot, approvedSha256:snapshot.catalogSha256,
    ownerConfirmation:"publish-exact-revision",
  }), /readback timeout/);
  assert.equal(repo.current.previousReleaseId, first);
  assert.equal(repo.docs.size, 2);
  await rollbackRelease(repo, context, {
    expectedRevision:repo.current._rev, targetReleaseId:first, ownerConfirmation:"restore-exact-revision",
  });
  assert.equal(repo.current.releaseId,first);
});
