"""Use a fresh profile and synthetic copy only, never a live site or storage API."""
import json, shutil, sys, tempfile, hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base='http://127.0.0.1:'+str(int(sys.argv[1]))
room=base+'/ja/kanri-demo/visual/multi'
out=Path(sys.argv[2])
out.mkdir(exist_ok=True)
works=[1,2,4,5,6,8,11,13,14,15,16,18,19,20,26,27,34,36,37,38,39,40]
sizes=[390,1280,320,768]
latin="<i>Specimen</i>  × <i>pseudobotanicafictissima</i> ‘Test’"
raw=latin.replace('<i>','').replace('</i>','')
# Optional local lengths only. No source text or real captions are accepted.
lengths=json.loads(Path(sys.argv[3]).read_text()) if len(sys.argv)>3 else {}
def sample(i,lang):
    lens=lengths.get(str(i),{}).get(lang,[8,14,393])
    texts=['架空の果物','試験品種','試験用の文章です。'] if lang=='ja' else ['Test fruit','TestCultivar','Example text for layout verification. ']
    return {k: (s*100)[:n] for k,s,n in zip(['fruit','cultivar','caption'],texts,lens)}
measure="""() => {
const query=s=>Array.from(document.querySelectorAll(s));
const fields=query('[data-book],[data-preview=latin]');
const copy=document.querySelector('main').cloneNode(true);
copy.querySelectorAll('[data-book],[data-preview=latin],script,style').forEach(n=>n.remove());
return {text:copy.textContent,nav:document.querySelector('header').textContent,
images:query('main img').map(i=>[i.src,i.alt,i.offsetWidth,i.offsetHeight]),
columns:query('.workCard').map(c=>[c.offsetLeft,c.offsetWidth]),
bad:fields.filter(e=>e.textContent&&(!e.offsetHeight||e.scrollWidth>e.clientWidth+1)).map(e=>e.dataset),
over:document.documentElement.scrollWidth-innerWidth,
broken:query('main img').filter(i=>!i.naturalWidth).length,
values:fields.map(e=>e.textContent),italic:query('[data-preview=latin] i').map(n=>n.textContent)}
}"""
def stable(d):
    return {k:d[k] for k in ['text','nav','images','columns']}
def open_room(context):
    t=context.new_page()
    t.set_default_timeout(15000)
    t.on('pageerror',lambda e: errors.append(str(e)))
    t.goto(room)
    expect(t.locator('select').first).to_be_enabled()
    return t
def pick(t,work):
    sel=t.locator('select').first
    sel.select_option(work)
    expect(sel).to_have_value(work)
    expect(t.get_by_placeholder('原本どおりに入力')).to_be_enabled()
def values(t,i,fill):
    for lang in ['ja','en']:
        for k,v in sample(i,lang).items():
            el=t.locator(f'textarea[lang="{lang}"][data-book="{k}"]')
            if fill:el.fill(v)
            expect(el).to_have_value(v)
    el=t.get_by_placeholder('原本どおりに入力')
    if fill:el.fill(latin)
    expect(el).to_have_value(latin)
def snapshot(t,work,w):
    t.get_by_text(str(w)+'px',exact=True).click()
    expect(t.locator('iframe').first).to_have_attribute('width',str(w))
    for j,lang in enumerate(['ja','en']):
        f=t.frame_locator('iframe').nth(j)
        el=f.locator('#work-'+work.lower()+'[data-preview=target]')
        expect(el).to_be_visible(timeout=30000)
        expect(f.locator('[data-preview=latin]')).to_have_text(raw)
        d=el.evaluate('async e=>{const document=e.ownerDocument,innerWidth=document.defaultView.innerWidth;await document.fonts.ready;return ('+measure+')()}')
        expected=sample(int(work[-3:]),lang)
        assert d['values']==[expected['fruit'],expected['cultivar'],raw,expected['caption']],d['values']
        assert d['italic']==['Specimen','pseudobotanicafictissima']
        assert not (d['bad'] or d['over'] or d['broken']),(lang,w,d['bad'],d['over'],d['broken'])
        ref=baseline[lang,w]
        for k,v in stable(d).items():
            if v!=ref[k]:
                print('difference',lang,w,k,str(v)[:100],str(ref[k])[:100],flush=True)
                if k in ['images','columns']:print([(a,b) for a,b in zip(v,ref[k]) if a!=b][:2])
                else:print(next(((idx,v[idx-10:idx+30],ref[k][idx-10:idx+30]) for idx,x in enumerate(v) if idx>=len(ref[k]) or x!=ref[k][idx]),'length'))
                raise AssertionError(k)
        yield [work,w,lang,hashlib.sha256(json.dumps(ref).encode()).hexdigest()]
errors=[]
baseline={}
with tempfile.TemporaryDirectory() as root,sync_playwright() as pw:
    def launch():
        return pw.chromium.launch_persistent_context(root,executable_path=shutil.which('chromium'),locale='ja-JP',viewport={'width':1280,'height':900})
    c=launch()
    for lang in ['ja','en']:
        page=c.new_page()
        page.goto(base+('/ja' if lang=='ja' else '')+'/works/canvas-botanical-studies')
        page.evaluate("async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>{const pic=new Image();pic.src=i.src;return pic.decode()}))}")
        for w in sizes:
            page.set_viewport_size({'width':w,'height':844 if w<701 else 900})
            baseline[lang,w]=stable(page.evaluate(measure))
        page.close()
    t=open_room(c)
    for phase in ['saved','reload','restart']:
        if phase=='reload':
            t.reload()
            expect(t.locator('select').first).to_be_enabled()
        if phase=='restart':
            c.close()
            c=launch()
            t=open_room(c)
        with (out/(phase+'.jsonl')).open('w') as target:
            for i in works:
                work=f'MS-CS-{i:03d}'
                pick(t,work)
                values(t,i,phase=='saved')
                if phase=='saved':
                    t.get_by_text('下書きを保存',exact=True).click()
                    expect(t.locator('main [role=status]')).to_contain_text('保存しました')
                    values(t,i,False)
                if i==1:t.get_by_text('左右で比較する').click()
                for w in sizes:
                    for row in snapshot(t,work,w):print(json.dumps(row),file=target,flush=True)
                print(phase,work,flush=True)
    c.close()
    assert not errors,errors
