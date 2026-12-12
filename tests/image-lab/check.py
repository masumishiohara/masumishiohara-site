from pathlib import Path
import shutil, tempfile, json, subprocess, unittest, hashlib
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
def files(d):
    return {str(p.relative_to(d)):hashlib.sha256(p.read_bytes()).hexdigest()
            for p in d.rglob('*') if p.is_file()}
def check(d, name):
    allowed=json.loads((root/'manifest.json').read_text())[name]
    if d.is_symlink() or any(p.is_symlink() or not (p.is_file() or p.is_dir())
        or (p.is_dir() and p!=d/'public') for p in d.rglob('*')) or files(d)!=allowed:
        raise ValueError('Unexpected file or modified content')
class Checks(unittest.TestCase):
    def test_packaging(self):
        for name in ['probe','site']:
            check(root/name,name)
            with tempfile.TemporaryDirectory() as t:
                d=Path(t)/name
                shutil.copytree(root/name,d)
                for f in ['.env','.git','public/other.jpg','api.js','.vercel']:
                    (d/f).touch()
                    with self.assertRaises(ValueError): check(d,name)
                    (d/f).unlink()
                (d/'public/alias').symlink_to(d/'public/index.html')
                with self.assertRaises(ValueError): check(d,name)
    def test_build_boundary(self):
        for name,stage in [('probe','production'),('site','preview')]:
            with tempfile.TemporaryDirectory() as t:
                d=Path(t)/name
                shutil.copytree(root/name,d)
                env=dict(VERCEL='1',VERCEL_PROJECT_ID='prj_zPVcR2YKAwdKu1TKI8pz0rFVrTdT',
                         VERCEL_ENV=stage,VERCEL_TARGET_ENV=stage)
                def build(**override):
                    return subprocess.run([shutil.which('node'),'guard.mjs'],cwd=d,
                        env={**env,**override},capture_output=True).returncode
                self.assertEqual(build(),0)
                for bad in [dict(VERCEL=''),dict(VERCEL_PROJECT_ID='other'),dict(VERCEL_ENV='development'),
                            dict(VERCEL_TARGET_ENV='other'),dict(BLOB_READ_WRITE_TOKEN='dummy'),
                            dict(NEXT_PUBLIC_SANITY_PROJECT_ID='dummy')]:
                    self.assertNotEqual(build(**bad),0)
                other='production' if stage=='preview' else 'preview'
                self.assertNotEqual(build(VERCEL_ENV=other,VERCEL_TARGET_ENV=other),0)
                (d/'public/index.html').write_text('modified')
                self.assertNotEqual(build(),0)
    def test_screens(self):
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=shutil.which('chromium'))
            for name in ['probe','site']:
                d=root/name
                check(d,name)
                headers={i['key']:i['value'] for i in json.loads((d/'vercel.json').read_text())['headers'][0]['headers']}
                self.assertIn("connect-src 'none'",headers['Content-Security-Policy'])
                self.assertEqual(headers['Cache-Control'],'private, no-store')
                for w,h in [(1440,960),(390,844),(320,650)]:
                    page=browser.new_page(viewport=dict(width=w,height=h),service_workers='block')
                    unexpected=[]
                    def route(r):
                        url=r.request.url
                        allowed={'https://lab.invalid/':'index.html'}
                        if name=='site': allowed['https://lab.invalid/layout.css']='layout.css'
                        if url not in allowed or r.request.method!='GET':
                            unexpected.append(url)
                            return r.abort()
                        r.fulfill(path=d/'public'/allowed[url],headers=headers)
                    page.route('**/*',route)
                    page.goto('https://lab.invalid/')
                    self.assertEqual(page.locator('script,form,iframe,input[type=file],a,img').count(),0)
                    self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
                    if name=='site':
                        slot=page.locator('[data-editor-slot=home-hero]')
                        self.assertEqual(slot.count(),1)
                        before=page.screenshot(full_page=True)
                        original=slot.screenshot()
                        fixed=page.locator('.strip').screenshot()
                        page.locator('label[for=new]').click()
                        self.assertTrue(page.locator('#new').is_checked())
                        self.assertNotEqual(original,slot.screenshot())
                        self.assertEqual(fixed,page.locator('.strip').screenshot())
                        page.locator('label[for=old]').click()
                        self.assertEqual(before,page.screenshot(full_page=True))
                    else:
                        self.assertIn('LAB-CHECK-01',page.inner_text('body'))
                    self.assertFalse(unexpected)
                    self.assertEqual(page.evaluate('localStorage.length+sessionStorage.length'),0)
                    self.assertFalse(page.context.cookies())
                    page.close()
            browser.close()
if __name__=='__main__': unittest.main(verbosity=2)
