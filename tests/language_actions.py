"""Exercise the production language dialog and URL preservation in a clean profile."""
from playwright.sync_api import sync_playwright,expect
from public_languages import LANGUAGES,local,INDEX
from pathlib import Path
import sys,shutil

base=sys.argv[1].rstrip('/')
out=Path(sys.argv[2]) if len(sys.argv)>2 else None
if out: out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=shutil.which('chromium'))
 errors=[]
 t=b.new_page(locale='ja-JP')
 t.set_default_timeout(6500)
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.on('console',lambda m:errors.append(m.text[:180]) if m.type=='error' else None)
 trigger=t.locator('[aria-haspopup=dialog]')
 panel=t.locator('dialog')
 for width,height,lang in [(1280,900,'ja'),(390,844,'ar'),(320,680,'hi'),(740,320,'id')]:
  t.set_viewport_size(dict(width=width,height=height))
  t.goto(base+local('/',lang))
  t.wait_for_timeout(300)
  if out:t.screenshot(path=out/f'{lang}-home.png')
  trigger.focus()
  t.keyboard.press("Enter")
  expect(panel).to_be_visible()
  expect(panel.locator("a")).to_have_count(len(LANGUAGES))
  expect(panel.locator('[aria-current=page]')).to_be_focused()
  assert panel.evaluate('d=>d.scrollWidth<=d.clientWidth+1 && d.getBoundingClientRect().width<=innerWidth')
  if out:t.screenshot(path=out/f'{lang}-menu.png')
  t.keyboard.press("Escape")
  expect(trigger).to_be_focused()
  trigger.click()
  t.mouse.click(3,3)
  expect(panel).to_be_hidden()
  trigger.click()
  panel.locator("button").click()
  expect(trigger).to_be_focused()
  print(width,lang,'dialog OK',flush=True)
 route='/works/canvas-botanical-studies'
 suffix='?source=local#work-ms-cs-002'
 t.set_viewport_size(dict(width=390,height=844))
 t.goto(base+route+suffix)
 for lang in LANGUAGES[1:]+['en']:
  t.wait_for_timeout(200)
  trigger.click()
  link=panel.locator(f'a[hreflang="{lang}"]')
  dest=local(route,lang)+suffix
  expect(link).to_have_attribute("href",dest)
  link.focus()
  t.keyboard.press('Enter')
  t.wait_for_url(base+dest)
  expect(t.locator('html')).to_have_attribute("lang",lang)
  expect(t.locator('#work-ms-cs-002')).to_be_in_viewport()
  assert not panel.is_visible()
  print(lang,'work OK',flush=True)
 t.go_back()
 expect(t.locator('html')).to_have_attribute('lang','ru')
 t.reload()
 expect(t.locator('html')).to_have_attribute('lang','ru')
 t.goto(base+'/ar')
 t.locator('main a[href="/ar'+INDEX+'"]').first.click()
 t.wait_for_url(base+'/ar'+INDEX)
 t.locator('.seriesCard a').first.click()
 t.wait_for_url(base+'/ar'+route)
 assert not errors,errors[:4]
 for path in ['/xx','/ar/about','/hi/works/unknown','/fr/ja/kanri-demo/visual','/ja/kanri-demo/visual']:
  assert t.goto(base+path).status==404,path
 print("history, cards, unknown routes, editor guard OK")
 b.close()
