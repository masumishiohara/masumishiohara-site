"""Local Chromium smoke test. Uses fresh contexts and the repository's own photographs."""
from hashlib import sha256
import json
import os
from pathlib import Path
from shutil import which

from playwright.sync_api import expect, sync_playwright
from fixed_hero import fixed_page, check_approved

ZOOM = 163.7

URL = f"http://localhost:{int(os.environ.get('PORT', '3000'))}/ja/kanri-demo/visual"
GALLERY = Path(__file__).resolve().parents[1] / 'public/gallery/black-ground-botanical-works'
PHOTO = GALLERY / '008.jpg'
PEAR = GALLERY / '001.jpg'
HERO = '[data-editor-slot="home-hero"]'
OVERLAY = '[data-comparison-slot="home-hero"]'


LANDSCAPE = GALLERY.parent / "cultivated-fruit-compositions/001.jpg"


def geometry(frame, zoom, fit, offsets):
    values = frame.locator(OVERLAY).evaluate("""box => {
      const photo = box.querySelector("img"), b = box.getBoundingClientRect();
      const r = photo.getBoundingClientRect();
      return [b.width-2*box.clientLeft, b.height-2*box.clientTop,
              photo.naturalWidth, photo.naturalHeight, r.width, r.height,
              r.left-b.left-box.clientLeft, r.top-b.top-box.clientTop,
              getComputedStyle(photo).maxWidth, getComputedStyle(box).overflow];
    }""")
    w, h, nw, nh, pw, ph, x, y, maximum, clip = values
    assert maximum == "none" and clip == "hidden"
    scale = (min if fit == "contain" else max)(w/nw, h/nh)*zoom/100
    assert abs(pw/ph/(nw/nh)-1) < .01, values
    assert abs(pw-nw*scale) < .1 and abs(ph-nh*scale) < .1, values
    for size, photo, actual, offset in zip((w, h), (pw, ph), (x, y), offsets):
        assert abs(actual + photo/2 - size*(.5+offset/100)) < .1, (values, offsets)
    return pw, ph, x, y


def sliders(page, x, y):
    page.get_by_label("横位置").fill(str(x))
    page.get_by_label("縦位置").fill(str(y))


def read_offsets(page):
    return [float(page.get_by_label(label).input_value()) for label in ("横位置", "縦位置")]


def drag(page, touch, keep=False, zoom=200, fit="cover", start=(0, 0)):
    frame = page.frames[1]
    box = frame.locator(OVERLAY)
    page.get_by_text("メイン作品", exact=True).click()
    page.locator("[data-board]").evaluate("b=>b.scrollIntoView({block:'center',behavior:'instant'})")
    frame.wait_for_function("scrollY > 0")
    # Let the outer board and iframe finish the jump before sampling screen coordinates.
    page.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))")
    bounds = box.bounding_box()
    x = bounds["x"] + bounds["width"]/2
    y = bounds["y"] + bounds["height"]/2
    scale = page.locator("iframe").evaluate("f=>f.getBoundingClientRect().width/f.offsetWidth")
    before = geometry(frame, zoom, fit, start)
    if touch:
        session = page.context.new_cdp_session(page)
        def send(kind, dx, dy):
            session.send("Input.dispatchTouchEvent", {"type": kind,
                         "touchPoints": [] if kind == "touchEnd" else [{"x": x+dx, "y": y+dy}]})
        send("touchStart", 0, 0)
        send("touchMove", 18, 18)
        send("touchMove", 36, 30)
        send("touchEnd", 36, 30)
        session.detach()
    else:
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x-30, y-30, steps=4)
        assert all(v < origin for v, origin in zip(read_offsets(page), start))
        page.mouse.move(x+36, y+30, steps=5)
        page.mouse.up()
    expect(page.get_by_label("横位置")).not_to_have_value(str(start[0]))
    offsets = read_offsets(page)
    assert all(v > origin for v, origin in zip(offsets, start)), offsets
    after = geometry(frame, zoom, fit, offsets)
    assert abs((after[2]-before[2])*scale-36) < 2, (before, after, scale)
    assert abs((after[3]-before[3])*scale-30) < 2
    assert box.bounding_box() == bounds, (bounds,box.bounding_box(),page.evaluate("scrollY"),frame.evaluate("scrollY"))
    if keep:
        return
    box.press("ArrowLeft")
    assert read_offsets(page)[0] == round(offsets[0]-1, 1)
    box.press("Shift+ArrowRight")
    box.press("Shift+ArrowUp")
    assert read_offsets(page) == [round(offsets[0]-.9, 1), round(offsets[1]-.1, 1)]
    page.get_by_text("写真を中央に戻す").click()
    geometry(frame, zoom, fit, [0, 0])


def exercise(page, touch):
    frame = page.frames[1]
    expect(frame.locator(OVERLAY)).to_have_count(1)
    assert frame.evaluate("innerWidth") == (390 if touch else 1280)
    # The portrait fixture matches the width of the 3:4 frame at 100%.
    page.get_by_label("表示枠の縦横比").select_option("3 / 4")
    page.get_by_label("フィット").select_option("contain")
    page.get_by_label("倍率").fill("100")
    sliders(page, 0, 0)
    layout = """() => Array.from(document.querySelectorAll("header,main,main section,main a,main a span,main img:not([data-editor-slot]):not([src^='blob:'])"),
      el=>{const r=el.getBoundingClientRect();return [r.x+scrollX,r.y+scrollY,r.width,r.height]})"""
    before = frame.evaluate(layout)
    drag(page, touch, zoom=100, fit="contain")
    # A completely empty mask remains a drag target.
    sliders(page, -125, -125)
    drag(page, touch, zoom=100, fit="contain", start=(-125, -125))
    for x, y in [(100,-100),(-200,200),(200,-200)]:
        sliders(page, x, y)
        geometry(frame, 100, "contain", (x, y))
        assert read_offsets(page) == [x, y]
    page.get_by_text("写真を中央に戻す").click()
    geometry(frame, 100, "contain", (0,0))
    number = page.get_by_label("横の移動量")
    number.focus()
    number.press("Control+a")
    number.press_sequentially("-106.7")
    number.press("Enter")
    assert read_offsets(page)[0] == -106.7
    page.get_by_label("縦の移動量").fill("120.3")
    geometry(frame, 100, "contain", (-106.7,120.3))
    assert before == frame.evaluate(layout), [(i,a,b) for i,(a,b) in enumerate(zip(before,frame.evaluate(layout))) if a!=b][:6]
    page.get_by_label("倍率").fill("200")
    sliders(page, 75, -75)
    _, _, left, top = geometry(frame, 200, "contain", (75,-75))
    assert left > 0 and top < 0
    expect(frame.locator(OVERLAY)).to_have_css("background-color","rgb(0, 0, 0)")
    assert before == frame.evaluate(layout), [(i,a,b) for i,(a,b) in enumerate(zip(before,frame.evaluate(layout))) if a!=b][:6]
    sliders(page, -37, -28)
    zoom = page.get_by_label("倍率")
    for ratio in ("3 / 4", "1 / 1", "2 / 3", "4 / 3"):
        page.get_by_label("表示枠の縦横比").select_option(ratio)
        expect(frame.locator(OVERLAY)).to_have_css("aspect-ratio", ratio)
        for fit in ("contain", "cover"):
            page.get_by_label("フィット").select_option(fit)
            for z in (25, 50, 100, 150, 200, 100):
                zoom.fill(str(z))
                measured = geometry(frame, z, fit, [-37, -28])
                if z == 100:
                    base = measured
                if z == 200:
                    assert all(abs(measured[i]/base[i]-2) < .01 for i in (0, 1))
                    for edge in (-200, 200):
                        sliders(page, edge, edge)
                        geometry(frame, z, fit, [edge, edge])
                    sliders(page, -37, -28)
            assert measured == base
    zoom.fill("200")
    sliders(page, 0, 0)
    drag(page, touch)
    if not touch:
        # Start near the limits and drag outside the mask in both directions.
        box = frame.locator(OVERLAY)
        for direction in (-1, 1):
            sliders(page, direction*150, direction*150)
            page.locator("[data-board]").evaluate("b=>b.scrollIntoView({block:'center',behavior:'instant'})")
            bounds = box.bounding_box()
            x = bounds["x"] + bounds["width"]/2
            y = bounds["y"] + bounds["height"]/2
            page.mouse.move(x, y)
            page.mouse.down()
            page.mouse.move(x+direction*bounds["width"]*.6, y+direction*bounds["height"]*.6, steps=6)
            assert read_offsets(page) == [direction*200]*2
            geometry(frame, 200, "cover", [direction*200]*2)
            # Reversing inside the overshoot must immediately move the photo back.
            page.mouse.move(x+direction*bounds["width"]*.55, y+direction*bounds["height"]*.55, steps=3)
            page.mouse.up()
            assert all(194 < direction*v < 196 for v in read_offsets(page))
            geometry(frame, 200, "cover", read_offsets(page))


def export(page):
    with page.expect_download() as pending:
        page.get_by_text("更新ファイルを書き出す").click()
    return pending.value.path().read_bytes()


def check_pair(page, width, originals, offsets, capture):
    page.wait_for_function("w=>document.querySelectorAll('iframe')[1]?.contentWindow.innerWidth===w",arg=width)
    left, right = page.frames[1:]
    expect(right.locator(OVERLAY)).to_have_count(1)
    expect(left.locator(OVERLAY)).to_have_count(0)
    for frame in (left, right):
        assert frame.evaluate("innerWidth") == width
        assert frame.evaluate("Array.from(document.images,i=>i.src).filter(s=>!s.startsWith('blob:'))") == originals
        assert frame.evaluate("Array.from(document.images,i=>i).filter(i=>!i.closest('[data-comparison-slot]')&&getComputedStyle(i).display==='none').length") == int(frame == right)
        assert frame.evaluate("document.documentElement.scrollHeight > innerHeight*3")
    assert left.locator('body').inner_text() == right.locator('body').inner_text()
    if capture:
        # The 3:4 fixture keeps the original frame, caption and all other sections aligned.
        layout = """() => Array.from(document.querySelectorAll('main, main section, main a, main a span:not([data-comparison-slot])'),
          el => { const r = el.getBoundingClientRect(); return [r.left, r.top+scrollY, r.width, r.height]; })"""
        assert left.evaluate(layout) == right.evaluate(layout)
    expect(right.locator(OVERLAY)).to_have_css("aspect-ratio", "3 / 4" if capture else "4 / 3")
    expect(right.locator(OVERLAY)).to_have_css("background-color", "rgb(0, 0, 0)" if capture else "rgb(17, 34, 51)")
    fixed = geometry(right, ZOOM, "cover", offsets)
    assert right.locator(OVERLAY).evaluate("el=>!el.onpointerdown && !el.onkeydown && !el.querySelector('img').draggable")
    expect(page.locator("iframe").last).to_have_css("pointer-events","none")
    assert geometry(right, ZOOM, "cover", offsets) == fixed
    page.get_by_text("末尾", exact=True).click()
    for frame in (left, right):
        frame.wait_for_function("scrollY+innerHeight>=document.documentElement.scrollHeight-2")
    page.get_by_text("先頭", exact=True).click()
    for frame in (left, right):
        frame.wait_for_function("scrollY===0")
    page.get_by_text("メイン作品", exact=True).click()
    if capture and os.getenv("CAPTURE"):
        # Expand the same two frames for a full-length review image. Freeze viewport-relative CSS.
        board = page.locator("[data-board]")
        board.evaluate("""board => {
          const frames = [...board.querySelectorAll("iframe")];
          const heights = frames.map(frame => {
            const doc = frame.contentDocument;
            for (const el of doc.querySelectorAll('main,section')) {
              el.style.minHeight = frame.contentWindow.getComputedStyle(el).minHeight;
            }
            frame.contentWindow.scrollTo(0,0);
            return doc.documentElement.scrollHeight;
          });
          const scale = frames[0].getBoundingClientRect().width / frames[0].offsetWidth;
          frames.forEach((frame,i) => {
            frame.style.height = heights[i] + "px";
            frame.parentElement.style.height = Math.ceil(heights[i]*scale)+"px";
          });
          const pair = frames[0].parentElement.parentElement.parentElement;
          const scroll = pair.parentElement.parentElement;
          scroll.scrollTop = 0;
          scroll.nextElementSibling.style.display = "none";
          for(const el of [pair,pair.parentElement,scroll])
            el.style.height = Math.ceil(Math.max(...heights)*scale)+"px";
        }""")
        board.screenshot(path=f"{os.environ['CAPTURE']}/{width}.jpg", quality=88)


def run(browser, fixture):
    before = sha256(PEAR.read_bytes()).digest()
    editor = browser.new_page(viewport={"width": 1280, "height": 900}, has_touch=True)
    editor.set_default_timeout(10000)
    editor.goto(URL)
    frame = editor.frame_locator('iframe')
    hero = frame.locator(HERO)
    expect(hero).to_have_css("aspect-ratio", "3 / 4")
    expect(hero).to_have_css("object-fit", "contain")
    originals = editor.frames[1].evaluate("Array.from(document.images,i=>i.src)")
    assert originals.count(originals[0]) > 1
    frame.locator('main img').nth(4).click()
    expect(editor.get_by_text("選択中 ・ home-hero")).to_have_count(0)
    editor.get_by_text("先頭", exact=True).click()
    hero.click()
    expect(hero).to_have_css("outline-color", "rgb(255, 48, 48)")
    editor.get_by_label("写真を選ぶ").set_input_files(fixture)
    exercise(editor, False)
    sliders(editor, -37, -28)
    editor.set_viewport_size({"width":390, "height":844})
    editor.get_by_text("スマートフォン", exact=True).click()
    expect(editor.frame_locator("iframe").locator(OVERLAY)).to_have_count(1)
    geometry(editor.frames[1], 200, "cover", [-37, -28])
    exercise(editor, True)
    sliders(editor, 12.3, -21.4)
    ratio, color = ("3 / 4", "#000000") if fixture == PHOTO else ("4 / 3", "#112233")
    editor.get_by_label("表示枠の縦横比").select_option(ratio)
    editor.get_by_label("余白色").fill(color)
    editor.set_viewport_size({"width":1280, "height":900})
    editor.get_by_text("PC", exact=True).click()
    expect(editor.frame_locator("iframe").locator(OVERLAY)).to_have_count(1)
    geometry(editor.frames[1], 200, "cover", [12.3, -21.4])
    sliders(editor, 0, 0)
    editor.get_by_text("下書きを保存する").click()
    expect(editor.get_by_text("保存した変更を比較する")).to_be_visible()
    drag(editor, False, keep=True)
    expect(editor.get_by_text("未保存", exact=False)).to_be_visible()
    assert read_offsets(editor)[0] > 0
    # Keep the drag's vertical coordinate when setting a fractional zoom and X offset.
    editor.get_by_label("拡大率").fill(str(ZOOM))
    expect(editor.get_by_label("倍率")).to_have_value(str(ZOOM))
    editor.get_by_label("横位置").fill("47.5")
    offsets = read_offsets(editor)
    editor.get_by_text("下書きを保存する").click()
    expect(editor.get_by_text("保存した変更を比較する", exact=False)).to_be_visible()
    editor.reload()
    editor.get_by_text("下書きを復元する").click()
    expect(editor.frame_locator('iframe').locator(OVERLAY)).to_have_count(1)
    geometry(editor.frames[1], ZOOM, "cover", offsets)
    editor.get_by_text("保存した変更を比較する").click()
    expect(editor.locator("iframe")).to_have_count(2)
    check_pair(editor, 1280, originals, offsets, fixture == PHOTO)
    editor.get_by_text("スマートフォン", exact=True).click()
    check_pair(editor, 390, originals, offsets, fixture == PHOTO)
    data = export(editor)
    assert sha256(data[64:]).hexdigest().encode() == data[:64]
    header, photo = data[64:].split(b"\n", 1)
    info = json.loads(header)
    assert info['positionVersion'] == info['version'] == 2
    assert info['slotId'] == 'home-hero' and len(info['commit']) == 40
    assert photo == fixture.read_bytes() and sha256(photo).hexdigest() == info['sha256']
    assert [info[k] for k in ('fitPercent','offsetX','offsetY','fit','ratio','paddingColor')] == [ZOOM,*offsets,'cover',ratio,color]
    editor.get_by_text("画像管理室に戻る").click()
    expect(editor.frame_locator("iframe").locator(OVERLAY)).to_have_count(1)
    geometry(editor.frames[1], ZOOM, "cover", offsets)
    editor.get_by_label("倍率").fill("157.2")
    expect(editor.get_by_label("拡大率")).to_have_value("157.2")
    editor.get_by_text("下書きを復元する").click()
    expect(editor.get_by_label("倍率")).to_have_value(str(ZOOM))
    geometry(editor.frames[1], ZOOM, "cover", offsets)
    if fixture == PHOTO:
        fixed_page(editor, URL.split("/ja/")[0])
        check_approved(browser, info, fixture)
    editor.close()
    other = browser.new_page(viewport={"width":390,"height":844})
    other.goto(URL)
    def upload(content):
        other.get_by_label("更新ファイルを読み込む").set_input_files({
            "name":"test.msphoto", "mimeType":"application/octet-stream", "buffer":content})
    for broken in [data[:-1], data.replace(b'home-hero',b'home-herX')]:
        upload(broken)
        expect(other.get_by_role("status")).to_contain_text("破損")
    def rebuild(metadata):
        body = json.dumps(metadata).encode() + b"\n" + photo
        return sha256(body).hexdigest().encode() + body

    for change in ({"slotId": "other"}, {"positionVersion": 1}, {"offsetY": 200.1}, {"fitPercent": 163.71}):
        upload(rebuild({**info, **change}))
        expect(other.get_by_role("status")).to_contain_text("破損")
    if fixture == PHOTO:
        old = {**info, "version":1, "fitPercent":200, "key":info["key"].split("::position-v2")[0],
               "ratio":"3 / 4", "offsetX":-37, "offsetY":-28}
        del old["positionVersion"]
        upload(rebuild(old))
        expect(other.get_by_label("横位置")).to_have_value("37")
        geometry(other.frames[1], 200, "cover", [37,28])
    upload(data)
    expect(other.get_by_label("横位置")).to_have_value(str(offsets[0]))
    expect(other.frame_locator('iframe').locator(OVERLAY)).to_have_count(1)
    geometry(other.frames[1], ZOOM, "cover", offsets)
    other.get_by_text("下書きを保存する").click()
    other.get_by_text("保存した変更を比較する").click()
    again = export(other)
    geometry(other.frames[2], ZOOM, "cover", offsets)
    _, restored = again[64:].split(b"\n", 1)
    assert restored == photo
    assert again == data
    if fixture == PHOTO:
        # Construct a v1-only store in this disposable context and retain it across a v2 save.
        other.goto(URL)
        other.evaluate("""async key => {
          const req = r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
          const db=await req(indexedDB.open("masumi-shiohara-local-image-drafts"));
          const store=db.transaction("visual-drafts","readwrite").objectStore("visual-drafts");
          const d=await req(store.get(key));
          delete d.positionVersion;
          store.delete(key);
          await req(store.put({...d,fitPercent:200,key:key.split("::position-v2")[0],ratio:"3 / 4",offsetX:-37,offsetY:-28}));
          db.close();
        }""", info["key"])
        other.get_by_text("下書きを復元する").click()
        expect(other.get_by_label("横位置")).to_have_value("37")
        geometry(other.frames[1], 200, "cover", [37,28])
        other.get_by_text("下書きを保存する").click()
        expect(other.get_by_text("保存した変更を比較する")).to_be_visible()
        records = other.evaluate("""async () => {
          const req = r=>new Promise(resolve=>r.onsuccess=()=>resolve(r.result));
          const db=await req(indexedDB.open("masumi-shiohara-local-image-drafts"));
          const all=await req(db.transaction("visual-drafts").objectStore("visual-drafts").getAll());
          db.close();
          return all.map(d=>[d.positionVersion||1,d.offsetX,d.offsetY]);
        }""")
        assert sorted(records) == [[1,-37,-28],[2,37,28]]
    other.close()
    assert sha256(PEAR.read_bytes()).digest() == before
    print("OK: hero isolation, drafts, PC/mobile full scroll, tamper rejection, cross-session round trip")


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=which("chromium"), args=["--no-sandbox"])
        for fixture in (PHOTO, LANDSCAPE):
            print(fixture, flush=True)
            run(browser, fixture)
