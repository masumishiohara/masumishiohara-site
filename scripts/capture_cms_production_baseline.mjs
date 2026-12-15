/**
 * Read-only full-page public screenshot audit.
 * This script NEVER writes to the website, Sanity, or GitHub.
 * Usage: node --experimental-strip-types scripts/capture_cms_production_baseline.mjs
 */
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { workSeries } from "../app/work-series-data.ts";

const base = process.env.CMS_SCREENSHOT_BASE || "https://www.masumishiohara.com";
if(!["https://www.masumishiohara.com","http://127.0.0.1:3015"].includes(base))
  throw Error("Unexpected screenshot origin: only the public production and local test server are permitted.");
const directory = process.env.CMS_SCREENSHOT_DIRECTORY ||
  "artifacts/cms-live-baseline";
const extra = [
  "/","/ja","/projects/botanical-portraits",
  "/about","/ja/about","/exhibitions","/ja/exhibitions",
  "/contact","/ja/contact","/dossier","/curatorial",
  "/acquisitions","/archive",
];
const routes = [...new Set([...extra,...workSeries.map(p=>"/works/"+p.slug)])];
const variants=[
  {name:"pc",viewport:{width:1440,height:900},deviceScaleFactor:1},
  {name:"mobile",viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true},
];
const browser=await chromium.launch({headless:true});
await mkdir(directory,{recursive:true});
const evidence=[];
try {
  for(const variant of variants) {
    const context=await browser.newContext({
      ...variant,locale:"ja-JP",serviceWorkers:"block",
      colorScheme:"dark",
    });
    const page=await context.newPage();
    // Never permit a POST in the read-only baseline crawler.
    page.on("request",request=>{
      if(!["GET","HEAD"].includes(request.method()))
        throw Error("Unexpected write request: "+request.url());
    });
    for(const route of routes) {
      const target=base+route;
      const response=await page.goto(target,{
        waitUntil:"domcontentloaded",timeout:40000,
      });
      if(response?.status()!==200) {
        evidence.push({route,variant:variant.name,error:"HTTP "+response?.status()});
        console.warn("FAILED",variant.name,route,"HTTP",response?.status());
        continue;
      }
      // Hydration can replace lazy images after DOMContentLoaded.
      await page.waitForFunction(()=>{
        const images=[...document.images];
        for(const img of images) if(img.loading==="lazy") img.loading="eager";
        return images.every(img=>img.complete && img.naturalWidth>0);
      },null,{timeout:40000});
      const pageInfo=await page.evaluate(async()=>{
        await document.fonts.ready;
        const imgs=[...document.images];
        await Promise.all(imgs.map(img=>img.decode()));
        const paths = ["/works/canvas-botanical-studies", "/about", "/contact", "/exhibitions"];
        const expected = paths.includes(location.pathname) ? "/ja" + location.pathname :
          location.pathname === "/projects/botanical-portraits" ? "/ja/works" : "/ja";
        const language = document.querySelector(`a.languageSwitch[href="${expected}"]`);
        const bounds = language?.getBoundingClientRect();
        const japaneseLink = bounds && {
          text:language.textContent.trim(),
          visible:bounds.width>0 && bounds.height>0 && bounds.left>=0 &&
            bounds.right<=innerWidth && bounds.top>=0 && bounds.bottom<=innerHeight &&
            getComputedStyle(language).visibility==="visible",
        };
        const unloaded=imgs.filter(img=>!img.complete||!img.naturalWidth);
        return {
          title:document.title,japaneseLink,
          width:document.documentElement.scrollWidth,
          height:document.documentElement.scrollHeight,
          imageCount:imgs.length,
          imageFailures:unloaded.map(img=>img.getAttribute("src")).slice(0,10),
          main:!!document.querySelector("main"),
        };
      });
      if (pageInfo.imageFailures.length) throw Error("Incomplete photos: "+route);
      if (variant.name==="mobile" && !route.startsWith("/ja") &&
          (!pageInfo.japaneseLink?.visible || pageInfo.japaneseLink.text!=="日本語サイト"))
        throw Error("日本語サイトリンクを確認できません: "+route);
      const slug=route==="/"?"home":route.slice(1).replaceAll("/","__");
      const fileName=variant.name+"__"+slug+".jpg";
      const jpeg=await page.screenshot({
        path:join(directory,fileName),fullPage:true,type:"jpeg",quality:78,
        animations:"disabled",
      });
      const imageDigest=createHash("sha256").update(jpeg).digest("hex");
      evidence.push({
        ...pageInfo,route,variant:variant.name,
        fileName,sha256:imageDigest,size:jpeg.length,
      });
      console.log("BASELINE",variant.name,route,pageInfo.imageCount,
        "photo(s)",Math.round(jpeg.length/1024)+"KB");
    }
    await context.close();
  }
} finally {await browser.close();}
await writeFile(join(directory,"manifest.json"),JSON.stringify({
  base,createdAt:new Date().toISOString(),
  routeCount:routes.length,variants:variants.map(p=>p.name),
  totalCaptures:evidence.filter(item=>!!item.sha256).length,
  evidence,
},null,2)+"\n");
console.log("FINISHED",JSON.stringify({
  routes:routes.length,success:evidence.filter(e=>e.sha256).length,
  errors:evidence.filter(e=>e.error).length,
}));
