// Run against a local production build without credentials or provider access.
import {test} from "node:test";
import assert from "node:assert/strict";
const port=Number(process.env.TEST_PORT || 3610);
assert(Number.isInteger(port) && port>=1024 && port<=65535);
const base="http://127.0.0.1:"+port;
for(const path of ["/","/ja","/ja/kanri-demo/visual","/ja/kanri-demo/visual/compare","/ja/kanri-demo/visual/multi","/api/auth/session","/api/auth/providers"]){
  test("Local anonymous response "+path, async()=>{
    const res=await fetch(base+path,{redirect:"manual"});
    const h=name=>res.headers.get(name) || "";
    assert.equal(h("x-powered-by"),"");
    assert.equal(h("x-content-type-options"),"nosniff");
    if(path==="/" || path==="/ja"){
      assert.equal(res.status,200);
    }else{
      assert.equal(res.status,404);
      assert.match(h("cache-control"),/no-store/);
      assert.match(h("x-robots-tag"),/noindex/);
      assert.equal(h("referrer-policy"),"no-referrer");
      assert.equal(h("x-frame-options"),"DENY");
      assert.match(h("content-security-policy"),/frame-ancestors 'none'/);
      assert.equal(h("set-cookie"),"");
    }
    await res.body?.cancel();
  });
}
for(const prefix of ["","/ja"]){
  test("Works alias returns an HTTP destination "+prefix, async()=>{
    const res=await fetch(base+prefix+"/works",{redirect:"manual"});
    assert.equal(res.status,307);
    assert.equal(res.headers.get("location"),prefix+"/projects/botanical-portraits");
    await res.body?.cancel();
  });
}
