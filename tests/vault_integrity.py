"""Local, disposable storage test. Never connects to a site or uses a user profile."""
import subprocess, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

entry = "app/ja/kanri-demo/visual/multi/storage.ts"
old = subprocess.check_output(["git", "show", "22390ba444908e3324aa7fc51b6f9b3addf336d1:"+entry])
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
 for version, source in [("legacy",old),("test",Path(entry).read_bytes())]:
  subprocess.run(["node_modules/.bin/esbuild", "--loader=ts", "--bundle","--platform=browser",
                  "--global-name="+("vault" if version=="test" else "legacy"),
                  "--outfile="+str(Path(tmp)/f"vault-{version}.js")],
                 cwd=Path.cwd(),input=source.replace(b'from "./model"',b'from "./app/ja/kanri-demo/visual/multi/model"'),check=True)
 b=pw.chromium.launch(executable_path='/usr/bin/chromium')
 for i in range(3):
  context=b.new_context(service_workers="block")
  context.route('**/*', lambda route:route.fulfill(status=200,content_type="text/html",body="<html></html>"))
  p=context.new_page()
  p.goto('https://vault-test.invalid/')
  for name in ['legacy','test']:p.add_script_tag(path=str(Path(tmp)/f'vault-{name}.js'))
  print(i,p.evaluate("""async iteration=>{
  const name='masumi-local-multilingual-drafts', pass='synthetic-only-'+iteration;
  let n=0;
  const ok = x=>{if(!x)throw Error('test '+n);n++};
  const rejects = async f=>{let failed=false;try{await f()}catch{failed=true}ok(failed)};
  const reset = ()=>new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase(name);req.onsuccess=()=>resolve();req.onerror=reject});
  const mutate=fn=>new Promise((resolve,reject)=>{
     const req=indexedDB.open(name);
     req.onsuccess=()=>{const db=req.result,tx=db.transaction('revisions','readwrite'),store=tx.objectStore('revisions'),r=store.getAll();
     r.onsuccess=()=>{const row=r.result[0];fn(row);store.put(row)};
     tx.oncomplete=()=>{db.close();resolve()};tx.onabort=reject};
  });
  const first={id:'home',latin:'<i>Testus</i> <i>ficta</i> ‘Sample’',copy:{ja:{title:'仮の作品',body:'試験用',alt:'仮画像'},en:{title:'Example',body:'Test',alt:'Example image'}},photo:await (await fetch('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')).blob()};
  const second={...first,latin:'<i>Testus</i>'};
  const t1=await legacy.saveDraft(first,0);
  const old=await legacy.exportBackup(pass);
  await reset();
  ok(await vault.importBackup(old,pass)===1);
  const t2=await vault.saveDraft(second,t1);
  const backup=await vault.exportBackup(pass);
  await reset();
  ok(await legacy.importBackup(backup,pass)===2);
  await reset();
  ok(await vault.importBackup(backup,pass)===2);
  const read=()=>vault.historyFor('home');
  const rows=await read();
  ok(rows.length===2 && rows[0].at===t2 && rows[1].at===t1 && rows[1].draft.latin===first.latin && rows[0].draft.latin===second.latin);
  ok(await vault.importBackup(backup,pass)===0);
  ok(await vault.importBackup(old,pass)===0);
  await rejects(()=>vault.saveDraft(first,t1));
  await rejects(()=>vault.importBackup(backup,pass+'X'));
  await rejects(()=>vault.importBackup(backup.slice(0,-1),pass));
  const data=new Uint8Array(await backup.arrayBuffer());data[data.length-1]^=1;
  await rejects(()=>vault.importBackup(new Blob([data]),pass));
  ok((await read())[0].at===t2);
  await reset(); await vault.importBackup(old,pass);
  const fork=await vault.saveDraft({...second,latin:'different'},t1);
  await rejects(()=>vault.importBackup(backup,pass));
  ok((await read())[0].at===fork);
  await mutate(row=>{if(iteration===0)row.draft.copy.ja.title='変化'; if(iteration===1)row.draft.photo=new Blob(['bad'],{type:'image/png'}); if(iteration===2)row.hash='0'.repeat(64)});
  await rejects(read);
  await rejects(()=>vault.exportBackup(pass));
  await rejects(()=>vault.saveDraft(first,fork));
  await rejects(()=>vault.importBackup(old,pass));
  await reset();
  const race=await Promise.allSettled([vault.saveDraft(first,0),vault.saveDraft(second,0)]);
  ok(race.filter(r=>r.status==='fulfilled').length===1 && (await read()).length===1);
  return n;
  }""",i),flush=True)
  context.close()
 b.close()
