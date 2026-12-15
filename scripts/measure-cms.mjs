// Isolated Chromium storage/crypto benchmark. No external network or real photos.
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const {outputFiles} = await build({
  stdin:{contents:['catalog','storage','encrypted-backup'].map(name=>
    'export * from "./app/ja/kanri-demo/visual/batch/'+name+'"').join('\n'),resolveDir:process.cwd()},
  globalName:"cms", format:"iife", bundle:true, write:false,
});
const browser = await chromium.launch({args:["--enable-precise-memory-info"]});
const results=[];
try {
  for (const count of [178,278,500,1000]) {
    const page=await browser.newPage();
    await page.route("**/*", r=>r.fulfill({contentType:"text/html",body:"<html></html>"}));
    await page.goto("http://127.0.0.1/isolated");
    await page.addScriptTag({content:outputFiles[0].text});
    const result=await page.evaluate(async count=>{
      const catalog=structuredClone(cms.baseline);
      const library={};
      const items=cms.all(catalog);
      const canvas=document.createElement("canvas");
      canvas.width=canvas.height=32;
      const ctx=canvas.getContext("2d");
      for(let i=0;i<count;i++){
        const id="QA-"+i;
        const item=items[i]??{...items[0],id,captionFor:id,title:id};
        if(i>=items.length) catalog.projects[0].works.push(item);
        ctx.fillStyle="rgb("+(i%256)+","+Math.floor(i/256)+",57)";
        ctx.fillRect(0,0,32,32);
        const file=await new Promise(resolve=>canvas.toBlob(resolve));
        const hash=await cms.digest(file);
        item.image="local:"+hash;
        library[item.image]={file,hash,width:32,height:32};
      }
      for(const p of catalog.projects)p.heroImage=p.works[0].image;
      const stats={count};
      const timed=async (key,fn)=>{
        const start=performance.now();
        const result=await fn();
        stats[key]=+(performance.now()-start).toFixed(3);
        stats[key+"HeapMiB"]=+(performance.memory.usedJSHeapSize/1048576).toFixed(2);
        return result;
      };
      const state=await timed("save",()=>cms.persist(cms.firstState,catalog,library,"synthetic"));
      const loaded=await timed("load",cms.restore);
      const ids=await timed("select100",()=>new Set(cms.all(cms.latest(loaded.state)).slice(0,100).map(w=>w.id)));
      if(ids.size!==100)throw Error("selection mismatch");
      const phrase="local-only-benchmark";
      const archive=await timed("backup",()=>cms.exportEncryptedBackup(state,library,phrase));
      const restored=await timed("restore",async()=>{
        const backup=await cms.decryptEncryptedBackup(archive,phrase);
        await cms.commitRestoredBackup(backup,state.head);
        return cms.restore();
      });
      const works=cms.all(cms.latest(restored.state));
      const expected=cms.byId(catalog);
      for(const w of works){
        if(expected.get(w.id)?.image!==w.image ||
            "local:"+await cms.digest(restored.library[w.image].file)!==w.image)
          throw Error("ID/hash mismatch");
      }
      return {...stats,verified:works.length,archiveBytes:archive.size};
    },count);
    assert.equal(result.verified,count);
    results.push(result);
    console.log(result);
    if(count===178) {
      // Regression: an archive with >11 MiB of history used to export
      // successfully and then fail the decoder's image-chunk size limit.
      await page.evaluate(async()=>{
        const {state,library}=await cms.restore();
        const head=state.history[0];
        const history=Array.from({length:300},(_,i)=>({...head,id:"version-"+i}));
        const phrase="synthetic-history-only";
        const file=await cms.exportEncryptedBackup({history,head:history[0].id},library,phrase);
        if(file.size<11*1048576)throw Error("Insufficient history coverage");
        const restored=await cms.decryptEncryptedBackup(file,phrase);
        if(restored.state.history.length!==300)throw Error("Missing history");
        const put=IDBObjectStore.prototype.put;
        let writes=0;
        IDBObjectStore.prototype.put=function(...args){
          const result=put.apply(this,args);
          if(this.name==="assets" && ++writes===99)this.transaction.abort();
          return result;
        };
        let rejected=false;
        try { await cms.commitRestoredBackup(restored,state.head); }
        catch { rejected=true; }
        finally { IDBObjectStore.prototype.put=put; }
        if(!rejected || writes!==99 || (await cms.restore()).state.head!==state.head)
          throw Error("Interrupted restore changed draft");
        await cms.commitRestoredBackup(restored,state.head);
        if((await cms.restore()).state.history.length!==300)throw Error("Restore retry failed");
      });
      console.log("Verified long history and atomic recovery after abort at image 99");
    }
    await page.close();
  }
  await mkdir("artifacts/cms-performance",{recursive:true});
  await writeFile("artifacts/cms-performance/results.json",JSON.stringify({
    browser:browser.version(),fixture:"32x32 synthetic PNG, one revision, ms and JS heap MiB",results,
  },null,2));
} finally { await browser.close(); }
