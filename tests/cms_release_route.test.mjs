// Bundle the real route, transaction adapter, reader and Japanese SSR page
// together. Replace only authentication and the network boundary. No token,
// production connection or write-enabled server is used in this test.
import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { renderToStaticMarkup } from "react-dom/server";

function memoryClient() {
  const docs = new Map();
  let writes = 0;
  return {
    get writes() { return writes; },
    addAsset(receipt) {
      const {assetId,sha1hash,width,height,size}=receipt;
      docs.set(assetId,{_type:"sanity.imageAsset",_id:assetId,sha1hash,size,
        metadata:{dimensions:{width,height}}});
    },
    fetch: async () => [{_id:"legacy",titleJa:"既存ページの作品"}],
    getDocument: async id => structuredClone(docs.get(id)),
    transaction() {
      const pending = [];
      return {
        createIfNotExists(doc) {
          if (!docs.has(doc._id)) pending.push(doc);
          return this;
        },
        create(doc) {
          assert(!docs.has(doc._id));
          pending.push(doc);
          return this;
        },
        patch(id, update) {
          const current = docs.get(id);
          update({
            ifRevisionId(rev) { assert.equal(current._rev, rev); return this; },
            set(values) { pending.push({...current,...values}); },
          });
          return this;
        },
        async commit() {
          writes++;
          for (const doc of pending) docs.set(doc._id,{...doc,_rev:"rev"+writes});
        },
      };
    },
  };
}

async function isolatedApp(client, env) {
  const {outputFiles} = await build({
    stdin:{resolveDir:process.cwd(),contents:`
      export * from "./app/api/owner/cms/release/route.ts";
      export * from "./lib/cms/public-release-reader.ts";
      export * from "./lib/cms/release-manifest.ts";
      export * from "./app/ja/kanri-demo/visual/batch/catalog.ts";
      export {default as seriesPage} from "./app/works/[slug]/page.tsx";
      export {default as japaneseCanvas} from "./app/ja/works/canvas-botanical-studies/page.tsx";
      export {default as indexPage} from "./app/projects/botanical-portraits/page.tsx";
      export {default as japaneseWorks} from "./app/ja/works/page.tsx";
    `},
    bundle:true, platform:"node", write:false, format:"cjs", jsx:"automatic",
    external:["react","react/jsx-runtime"],
    plugins:[{name:"memory-only",setup(b) {
      b.onResolve({filter:/next-sanity$|require-editor$|server-only$|^next\/navigation$/},
        ()=>({path:"stub",namespace:"memory"}));
      b.onLoad({filter:/.*/,namespace:"memory"},()=>({contents:
        "export function notFound(){throw Error(404)}; export const requireEditor=async()=>{}; export const createClient=()=>testClient;"}));
    }}],
  });
  const compiled={};
  const run = new Function("module","require","process","testClient","fetch",outputFiles[0].text);
  run(compiled, createRequire(import.meta.url), {env}, client, ()=>assert.fail("network disabled"));
  return compiled.exports;
}

test("publication and rollback round-trip the API, repository, public reader and Japanese SSR", async()=>{
  const sha="a".repeat(40);
  const env={
    NODE_ENV:"production", VERCEL_ENV:"production", VERCEL_GIT_COMMIT_SHA:sha,
    CMS_SITE_RELEASE_SOURCE:"static", CMS_SANITY_RELEASE_WRITES:"owner-approved-production",
    SANITY_CMS_RELEASE_TOKEN:"synthetic",
  };
  const client=memoryClient();
  const api=await isolatedApp(client,env);
  const render=async()=>renderToStaticMarkup(await api.japaneseWorks());
  const index=async()=>renderToStaticMarkup(await api.indexPage());
  const originalIndex=await index();
  const original=await render();
  assert.match(original,/既存ページの作品/);
  const submit=body=>api.POST(new Request("http://127.0.0.1/api/owner/cms/release",{
    method:"POST",body:JSON.stringify(body),headers:{
      origin:"https://www.masumishiohara.com","content-type":"application/json",
      "x-cms-owner-approval":"I-approved-this-exact-release",
    },
  }));
  assert.equal((await submit({action:"publish",siteCommit:sha})).status,403);
  env.CMS_SITE_RELEASE_SOURCE="sanity-release-pointer";
  assert.ok(await render()===original,"enabling the reader changed /ja/works before publication");
  for (const action of ["publish","restore"]) {
    for (const siteCommit of [undefined,"b".repeat(40)])
      assert.equal((await submit({action,siteCommit})).status,409);
    delete env.VERCEL_GIT_COMMIT_SHA;
    assert.equal((await submit({action,siteCommit:sha})).status,403);
    env.VERCEL_GIT_COMMIT_SHA=sha;
  }
  const catalog=structuredClone(api.baseline), assetMap={};
  catalog.projects[0].works[0].titleJa="承認した日本語タイトル";
  const originalIds=api.all(catalog).map(w=>w.id);
  const works=Array.from({length:100},(_,i)=>{
    const id="MS-QA-"+String(i+1).padStart(3,"0");
    const sha256=api.sha256(id);
    const sha1hash=sha256.slice(-40);
    const image="local:"+sha256;
    assetMap[image]={assetId:"image-"+sha1hash+"-32x32-png",sha1hash,sha256,width:32,height:32,size:128};
    if(i<99)client.addAsset(assetMap[image]);
    return {id,captionFor:id,image,title:"Study "+i,statement:"Test",titleJa:"試験 "+i};
  });
  const slug="isolated-test";
  catalog.projects.push({slug,code:"MS-QA",title:"Test",jp:"試験",statement:"Test series",
    heroImage:works[0].image,works});
  const snapshot=api.prepareImmutableRelease({catalog,assetMap,staticImages:api.inventory,originalIds});
  const publish={action:"publish",siteCommit:sha,ownerConfirmation:"publish-exact-revision",
    backupConfirmed:true,expectedRevision:null,approvedSha256:snapshot.catalogSha256,catalog,assetMap};
  assert.equal((await submit({...publish,approvedSha256:"f".repeat(64)})).status,409);
  // A missing final asset cannot leave a partial snapshot or move the pointer.
  assert.equal((await submit(publish)).status,409);
  assert.equal(client.writes,0);
  assert.ok(await render()===original);
  client.addAsset(assetMap[works[99].image]);
  assert.equal((await submit(publish)).status,200);
  const live=await api.getApprovedPublicCatalog();
  assert.deepEqual(live.series.flatMap(p=>p.works.map(w=>w.id)),[...originalIds,...works.map(w=>w.id)]);
  assert.ok((await index()).includes('/works/'+slug));
  const html=renderToStaticMarkup(await api.seriesPage({params:{slug}}));
  const ids=Array.from(html.matchAll(/<span>(MS-QA-\d+)<\/span>/g),m=>m[1]);
  assert.deepEqual(ids,works.map(w=>w.id));
  assert.ok(!html.includes("local:"));
  assert.match(await render(),/承認した日本語タイトル/);
  assert.equal((await submit(publish)).status,409);
  assert.equal(client.writes,1);
  const status=await (await api.GET()).json();
  assert.equal(status.currentReleaseId,snapshot._id);
  const rollback={action:"restore",siteCommit:sha,ownerConfirmation:"restore-exact-revision",
    expectedRevision:status.revision,targetReleaseId:null};
  assert.equal((await submit(rollback)).status,200);
  assert.equal((await api.getApprovedPublicCatalog()).source,"static");
  assert.ok(await render()===original,"restoration did not return /ja/works to baseline");
  assert.ok(await index()===originalIndex);
  await assert.rejects(api.seriesPage({params:{slug}}),/404/);
  assert.equal((await submit(rollback)).status,409);
  assert.equal(client.writes,2);
});

test("Canvas Studies serves only the approved bilingual text and preserves scientific typography", async () => {
  const client = memoryClient();
  const api = await isolatedApp(client, {CMS_SITE_RELEASE_SOURCE:"static"});
  const en = renderToStaticMarkup(await api.seriesPage({params:{slug:"canvas-botanical-studies"}}));
  const ja = renderToStaticMarkup(await api.japaneseCanvas());
  const names = html => [...html.matchAll(/<div class="latinName" lang="la">(.+?)<\/div>/g)].map(m=>m[1]);
  assert.equal(names(en).length,22);
  assert.deepEqual(names(ja),names(en));
  for (const html of [en,ja]) {
    assert.equal(html.match(/class="bookCaption"/g).length,22);
    assert.match(html,/<em>Prunus<\/em> <em>salicina<\/em> Lindl\./);
    assert.doesNotMatch(html,/IMG_\d+|metadataReviewStatus|bookImage/);
  }
  assert.match(ja,/キャンバスシート作品 004/);
  assert.doesNotMatch(ja,/Canvas Botanical Studies|Fruit and botanical forms/);
  assert.equal(en.match(/Fruit and botanical forms printed/g)?.length,1);
  for (const page of [en, ja]) assert.match(page, /translate="no"/);
  assert.match(ja,/すもも · ハニーハート/);
  assert.match(en,/Japanese plum · Honey Heart/);
  assert.doesNotMatch(en,/ハニーハート/);
  assert.deepEqual([...ja.matchAll(/<img src="([^"]+)"/g)].map(m=>m[1]),
                   [...en.matchAll(/<img src="([^"]+)"/g)].map(m=>m[1]));
  assert.equal(client.writes,0);
});
