from playwright.sync_api import sync_playwright
import sys,shutil
base='http://127.0.0.1:'+str(int(sys.argv[1]))
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'))
 for n in range(3):
  for lang in ['', '/ja']:
   page=b.new_page()
   page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
   page.goto(base+lang+'/works',wait_until='commit')
   page.wait_for_url(base+lang+'/projects/botanical-portraits',timeout=10000)
   print(n+1,lang+'/works',page.url[len(base):],flush=True)
   page.close()
 b.close()
