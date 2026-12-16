import { locales, pages } from "./locales";
export const preference = "portfolio_language";
export function chooseLanguage(code: string) {
  if (!locales.includes(code)) return;
  try {
    document.cookie =
      preference +
      "=" +
      code +
      "; Path=/; Max-Age=34560000; SameSite=Lax" +
      (location.protocol === "https:" ? "; Secure" : "");
  } catch {}
  try {
    localStorage.setItem(preference, code);
  } catch {}
}
// Also shipped with the static owner review. Run before first paint, and
// reconcile a restored history entry or background tab when it becomes active.
export const reconcile = `(function(){
 const languages=${JSON.stringify(locales)},routes=${JSON.stringify(pages)},key="${preference}";
 function check(){
 const path=location.pathname.replace(/\\/+$/,"")||"/",first=path.split("/")[1];
 const current=languages.includes(first)?first:"en",base=current==="en"?path:path.slice(first.length+1)||"/";
 if(!routes.includes(base))return;
 function readCookie(){
  try{return document.cookie.split("; ").find(pair=>pair.startsWith(key+"="))?.slice(key.length+1)}catch{}
 }
 const cookie=readCookie();
 let saved;
 try{saved=localStorage.getItem(key)}catch{}
 if(!languages.includes(saved))saved=cookie;
 // Legacy records have no timestamp. Prefer the local choice on conflict.
 // Reconcile before redirecting, since a server may also enforce the cookie.
 if(languages.includes(cookie)&&languages.includes(saved)&&cookie!==saved){
  try{document.cookie=key+"="+saved+"; Path=/; Max-Age=34560000; SameSite=Lax"+(location.protocol==="https:"?"; Secure":"")}catch{}
  if(readCookie()===cookie)saved=cookie;
 }
 if(languages.includes(saved)&&saved!==current){
 document.documentElement.style.visibility="hidden";
 const dest=saved==="en"?base:"/"+saved+(base==="/"?"":base);
 location.replace(dest+location.search+location.hash);
 }else document.documentElement.style.removeProperty("visibility");
 }
 check();addEventListener("pageshow",event=>{
  check();
  const hash=location.hash;
  if(!hash.startsWith("#work-")||!baseIsWork())return;
  const nav=performance.getEntriesByType("navigation")[0];
  if(!event.persisted&&nav?.type!=="back_forward")return;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   if(location.hash!==hash)return;
   const work=document.getElementById(hash.slice(1));
   if(!work)return;
   const box=work.getBoundingClientRect();
   if(box.bottom<=0||box.top>=innerHeight)work.scrollIntoView({block:"start",behavior:"instant"});
  }));
 });
 function baseIsWork(){return location.pathname.split("/").includes("works")}
 addEventListener("storage",e=>{if(e.key===key)check()});
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)check()});
})();`;
