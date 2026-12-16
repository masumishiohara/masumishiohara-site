import json,asyncio,hashlib,shutil,pathlib
from playwright.async_api import async_playwright
D=json.load(open('.github/plan.json'))
U='https://www.masumishiohara.com'
out=pathlib.Path('evidence')
out.mkdir(exist_ok=True)
log=open(out/'checks.jsonl','w')
bad=[]
def check(key,ok,detail=''):
 print(json.dumps([key,ok,detail]),file=log,flush=True)
 if not ok:
  bad.append(key)
  print('CHECK',key,str(detail)[:120])
async def run():
 async with async_playwright() as pw:
  req=await pw.request.new_context()
  for route in ['https://masumishiohara.com/',U+'/',U+'/ja/kanri-demo/visual',U+'/ja/kanri-demo/visual/compare']:
   x=await req.get(route,max_redirects=0)
   loc=x.headers.get('location','').split('?')[0]
   print(route,x.status,loc[:70])
   if 'kanri' in route: ok=x.status in [302,303,307] and loc in ['/api/auth/signin',U+'/api/auth/signin']
   else: ok=x.status==200 or (x.status in [301,302,307,308] and loc.rstrip('/')==U)
   check(route,ok,[x.status,loc])
  series={}
  for path,h in D['gallery']:
   series.setdefault(path.split('/')[2],[]).append(path)
   try:
    r=await req.get(U+path)
    got=hashlib.sha256(await r.body()).hexdigest()
    check(path,r.status==200 and got==h,got)
    await r.dispose()
   except Exception:check(path,False)
  print('assets',len(D['gallery']),len(bad))
  b=await pw.chromium.launch(executable_path=shutil.which('google-chrome'))
  ctx=await b.new_context(locale='ja-JP')
  sem=asyncio.Semaphore(3)
  async def screen(n,path,w,dest=None,redirect=False):
   async with sem:
    page=await ctx.new_page()
    key=[n,path,w,dest]
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)[:80]))
    try:
     await page.set_viewport_size(dict(width=w,height=844 if w<768 else 900))
     r=await page.goto(U+path,wait_until='commit')
     if redirect:
      await page.wait_for_url(U+dest,timeout=12000)
      check(key,r.status in [301,302,307,308],r.status)
      return
     await page.wait_for_load_state('domcontentloaded')
     await page.evaluate("async()=>{await document.fonts.ready;for(let i of document.images)i.loading='eager'}")
     await page.wait_for_function('[...document.images].every(i=>i.complete && i.naturalWidth>0)',timeout=20000)
     a=await page.evaluate("""()=>[document.documentElement.lang,document.documentElement.scrollWidth,document.querySelector('main')?.innerText.length,[...document.images].map(i=>i.getAttribute('src')).filter(s=>s?.startsWith('/gallery/'))]""")
     ok=r.status==200 and a[0]==('ja' if path.startswith('/ja') else 'en') and a[1]<=w and bool(a[2])
     if path.removeprefix('/ja').startswith('/works/'):
      seq=series[path.split('/')[-1]]
      ok=ok and a[3]==seq[:1]+seq+seq[1:]
     if n==1:
      if path.startswith('/ja'):
       session=await ctx.new_cdp_session(page)
       await session.send('DOM.enable')
       await session.send('CSS.enable')
       root=(await session.send('DOM.getDocument'))['root']['nodeId']
       nav=(await session.send('DOM.querySelector',{'nodeId':root,'selector':'nav a'}))['nodeId']
       fonts=(await session.send('CSS.getPlatformFontsForNode',{'nodeId':nav}))['fonts']
       ok=ok and any('CJK' in f['familyName'] and f['glyphCount']>0 for f in fonts)
       await session.detach()
      await page.screenshot(path=out/(str(w)+path.replace('/','_')+'.jpg'),quality=72,full_page=True,animations='disabled')
     if dest:
      selector='a.languageSwitch' if n=='language' else 'a'
      await page.locator(selector+'[href="'+dest+'"]:visible').first.click(timeout=7000)
      await page.wait_for_url(U+dest,timeout=10000)
      ok=ok and await page.locator('html').get_attribute('lang')==('ja' if dest.startswith('/ja') else 'en')
     check(key,ok and not errors,[r.status,a[:3],errors])
    except Exception as e:check(key,False,str(e)[:100])
    finally:await page.close()
  for n in range(1,4):
   await asyncio.gather(*(screen(n,path,w) for path in D['routes'] for w in [390,1280]))
   await asyncio.gather(*(screen(n,k,390,v,True) for k,v in D['redirects'].items()))
   print('round',n,'issues',len(bad))
  for label,k in [('language','switches'),('card','cards'),('width','extra')]:
   await asyncio.gather(*(screen(label,*x) for x in D[k]))
  await b.close()
  print('issues',len(bad))
  assert not bad
asyncio.run(run())
