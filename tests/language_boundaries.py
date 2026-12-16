"""Responsive header, touch and JavaScript-disabled checks against a production build."""
import shutil, sys
from playwright.sync_api import sync_playwright, expect
from public_languages import LANGUAGES, local

base=sys.argv[1].rstrip("/")
widths=[320,360,375,390,430,580,581,740,741,768,900,901,960,961,1024,1280,1440]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=shutil.which('chromium'))
    page=b.new_page(has_touch=True)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    for lang in LANGUAGES:
        page.goto(base+local('/',lang))
        button=page.locator("button[aria-haspopup=dialog]")
        expect(button).to_be_visible(timeout=12000)
        for w in widths:
            page.set_viewport_size({"width":w,"height":750})
            result=page.evaluate("""async()=>{
              await document.fonts.ready;
              const els=[...document.querySelectorAll('header.museuGlobalHeader a,button[aria-haspopup=dialog]')];
              const rs=els.map(e=>e.getBoundingClientRect());
              return els.flatMap((e,i)=>{
                const r=rs[i], others=rs.slice(i+1);
                if(r.left<-1||r.right>innerWidth+1||!r.width||!r.height||
                   others.some(b=>Math.min(b.right,r.right)-Math.max(b.left,r.left)>1 &&
                    Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top)>1))
                    return [e.innerText];
                return [];
              })
            }""")
            if result:errors.append([lang,w,result])
        page.set_viewport_size({"width":360,"height":720})
        button.tap()
        page.locator("dialog a[hreflang=ar]").tap()
        page.wait_for_url(base+'/ar')
        expect(page.locator('dialog')).to_be_hidden()
    fallback=b.new_page(java_script_enabled=False, viewport={"width":320,"height":700})
    fallback.goto(base+'/hi')
    fallback.locator("summary").click()
    fallback.locator('details a[hreflang=ar]').click()
    fallback.wait_for_url(base+'/ar')
    print(len(widths)*len(LANGUAGES),'boundaries, 15 touch switches, no JS',errors,flush=True)
    assert not errors
    b.close()
