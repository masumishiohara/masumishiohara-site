/**
 * Compare complete read-only Production and local production-build pages.
 * Perceptual canvas comparison at 500x<=2600px preserves whole-page context.
 * This script only reads local screenshots and writes a local JSON report.
 */
import { chromium } from "@playwright/test";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import { join } from "node:path";

const liveDir=process.env.CMS_PUBLIC_BASELINE_DIR||"artifacts/cms-live-baseline";
const localDir=process.env.CMS_LOCAL_BASELINE_DIR||"artifacts/cms-local-baseline";
const reportDir=process.env.CMS_COMPARISON_DIRECTORY||"artifacts/cms-comparison";
await mkdir(reportDir,{recursive:true});
const live=JSON.parse(await readFile(join(liveDir,"manifest.json"),"utf8"));
const local=JSON.parse(await readFile(join(localDir,"manifest.json"),"utf8"));
if(live.totalCaptures<50||live.routeCount!==local.routeCount||live.totalCaptures!==local.totalCaptures)
  throw Error("PC/スマホで比較するページ数が一致しません。");
const localByKey=new Map(local.evidence.map(e=>[e.variant+" "+e.route,e]));
const browser=await chromium.launch();
const page=await browser.newPage();
const reports=[];
let bad=0;
try{
  for(const source of live.evidence){
    const target=localByKey.get(source.variant+" "+source.route);
    if(!target||source.error||target.error||source.imageCount!==target.imageCount||
      source.imageFailures.length||target.imageFailures.length){
      bad++;reports.push({route:source.route,variant:source.variant,
        error:"比較対象または画像の読み込みが不完全です。"});continue;
    }
    const [before,after]=await Promise.all([
      readFile(join(liveDir,source.fileName)),
      readFile(join(localDir,target.fileName)),
    ]);
    const values=await page.evaluate(async({a,b})=>{
      const load=base64=>new Promise((ok,fail)=>{
        const image=new Image();
        image.onload=()=>ok(image);
        image.onerror=()=>fail(Error("スクリーンショットをデコードできません。"));
        image.src="data:image/jpeg;base64,"+base64;
      });
      const [one,two]=await Promise.all([load(a),load(b)]);
      const width=500,height=Math.min(2600,Math.ceil(Math.max(one.height,two.height)*
        width/Math.max(one.width,two.width)));
      const ctx=document.createElement("canvas").getContext("2d",{
        willReadFrequently:true,
      });
      ctx.canvas.width=width;ctx.canvas.height=height;
      function pixels(image){
        ctx.clearRect(0,0,width,height);
        ctx.drawImage(image,0,0,width,height);
        return ctx.getImageData(0,0,width,height).data;
      }
      const p=pixels(one),q=pixels(two);
      let error=0,large=0;
      for(let i=0;i<p.length;i+=4){
        const change=(Math.abs(p[i]-q[i])+
          Math.abs(p[i+1]-q[i+1])+Math.abs(p[i+2]-q[i+2]))/3;
        error+=change;
        if(change>32)large++;
      }
      return {
        beforeWidth:one.width,beforeHeight:one.height,
        afterWidth:two.width,afterHeight:two.height,
        avgAbsPixelError:Math.round(1000*error/(p.length/4)/255)/1000,
        strongDiffFraction:Math.round(1000*large/(p.length/4))/1000,
      };
    },{a:before.toString("base64"),b:after.toString("base64")});
    const layoutDrift=Math.abs(values.afterHeight-values.beforeHeight)/
      Math.max(1,values.beforeHeight);
    const issue=layoutDrift>0.03||values.strongDiffFraction>0.12;
    if(issue)bad++;
    reports.push({
      route:source.route,variant:source.variant,...values,
      layoutDrift:Math.round(layoutDrift*10000)/10000,
      sameScreenshotSha256:source.sha256===target.sha256,
      sourceImages:source.imageCount,localImages:target.imageCount,
      pass:!issue,
    });
    console.log(issue?"VISUAL_DIFF":"MATCH",source.variant,source.route,
      values.strongDiffFraction,Math.round(layoutDrift*100)+"% layout");
  }
}finally{await browser.close();}
const report={
  createdAt:new Date().toISOString(),
  source:live.base,target:local.base,
  total:reports.length,bad,pages:reports,
};
await writeFile(join(reportDir,"report.json"),JSON.stringify(report,null,2)+"\n");
console.log("BASELINE COMPARISON",report.total,"pages",bad,"significant differences");
if(bad)process.exitCode=1;
