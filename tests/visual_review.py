"""Local Chromium smoke test. Uses fresh contexts and the repository's own photographs."""
from hashlib import sha256
import json
import os
from pathlib import Path
from shutil import which

from playwright.sync_api import expect, sync_playwright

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
    for free, actual, offset in zip((w-pw, h-ph), (x, y), offsets):
        assert abs(actual-free*(50+offset)/100) < .1, (values, offsets)
    return pw, ph, x, y


def sliders(page, x, y):
    page.get_by_label("横位置").fill(str(x))
    page.get_by_label("縦位置").fill(str(y))


def read_offsets(page):
    return [float(page.get_by_label(label).input_value()) for label in ("横位置", "縦位置")]


def drag(page, touch, keep=False):
    frame = page.frames[1]
    box = frame.locator(OVERLAY)
    page.get_by_text("メイン作品", exact=True).click()
    page.locator("[data-board]").evaluate("b=>b.scrollIntoView({block:'center',behavior:'instant'})")
    frame.wait_for_function("scrollY > 0")
    bounds = box.bounding_box()
    x = bounds["x"] + bounds["width"]/2
    y = bounds["y"] + bounds["height"]/2
    scale = page.locator("iframe").evaluate("f=>f.getBoundingClientRect().width/f.offsetWidth")
    before = geometry(frame, 200, "cover", [0, 0])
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
        assert all(v > 0 for v in read_offsets(page))
        page.mouse.move(x+36, y+30, steps=5)
        page.mouse.up()
    expect(page.get_by_label("横位置")).not_to_have_value("0")
    offsets = read_offsets(page)
    assert all(v < 0 for v in offsets), offsets
    after = geometry(frame, 200, "cover", offsets)
    assert abs((after[2]-before[2])*scale-36) < 2, (before, after, scale)
    assert abs((after[3]-before[3])*scale-30) < 2
    assert box.bounding_box() == bounds
    if keep:
        return
    box.press("ArrowLeft")
    assert read_offsets(page)[0] == round(offsets[0]+1, 1)
    page.get_by_text("写真を中央に戻す").click()
    geometry(frame, 200, "cover", [0, 0])


def exercise(page, touch):
    frame = page.frames[1]
    expect(frame.locator(OVERLAY)).to_have_count(1)
    assert frame.evaluate("innerWidth") == (390 if touch else 1280)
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
                    for edge in (-50, 50):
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
            sliders(page, direction*49, direction*49)
            page.locator("[data-board]").evaluate("b=>b.scrollIntoView({block:'center',behavior:'instant'})")
            bounds = box.bounding_box()
            x = bounds["x"] + bounds["width"]/2
            y = bounds["y"] + bounds["height"]/2
            page.mouse.move(x, y)
            page.mouse.down()
            page.mouse.move(x-direction*bounds["width"]*.6, y-direction*bounds["height"]*.6, steps=6)
            page.mouse.up()
            assert read_offsets(page) == [direction*50]*2
            geometry(frame, 200, "cover", [direction*50]*2)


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
    expect(right.locator(OVERLAY)).to_have_css("aspect-ratio", "4 / 3")
    expect(right.locator(OVERLAY)).to_have_css("background-color", "rgb(17, 34, 51)")
    geometry(right, 200, "cover", offsets)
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
    editor.get_by_label("余白色").fill("#112233")
    editor.set_viewport_size({"width":1280, "height":900})
    editor.get_by_text("PC", exact=True).click()
    expect(editor.frame_locator("iframe").locator(OVERLAY)).to_have_count(1)
    geometry(editor.frames[1], 200, "cover", [12.3, -21.4])
    sliders(editor, 0, 0)
    editor.get_by_text("下書きを保存する").click()
    expect(editor.get_by_text("保存した変更を比較する")).to_be_visible()
    drag(editor, False, keep=True)
    expect(editor.get_by_text("未保存", exact=False)).to_be_visible()
    assert read_offsets(editor)[0] < 0
    editor.get_by_label("縦位置").fill("-28")
    offsets = read_offsets(editor)
    editor.get_by_text("下書きを保存する").click()
    expect(editor.get_by_text("保存した変更を比較する", exact=False)).to_be_visible()
    editor.reload()
    editor.get_by_text("下書きを復元する").click()
    expect(editor.frame_locator('iframe').locator(OVERLAY)).to_have_count(1)
    geometry(editor.frames[1], 200, "cover", offsets)
    editor.get_by_text("保存した変更を比較する").click()
    expect(editor.locator("iframe")).to_have_count(2)
    check_pair(editor, 1280, originals, offsets, fixture == PHOTO)
    editor.get_by_text("スマートフォン", exact=True).click()
    check_pair(editor, 390, originals, offsets, fixture == PHOTO)
    data = export(editor)
    assert sha256(data[64:]).hexdigest().encode() == data[:64]
    header, photo = data[64:].split(b"\n", 1)
    info = json.loads(header)
    assert info['slotId'] == 'home-hero' and len(info['commit']) == 40
    assert photo == fixture.read_bytes() and sha256(photo).hexdigest() == info['sha256']
    assert [info[k] for k in ('fitPercent','offsetX','offsetY','fit','ratio','paddingColor')] == [200,*offsets,'cover','4 / 3','#112233']
    editor.close()
    other = browser.new_page(viewport={"width":390,"height":844})
    other.goto(URL)
    def upload(content):
        other.get_by_label("更新ファイルを読み込む").set_input_files({
            "name":"test.msphoto", "mimeType":"application/octet-stream", "buffer":content})
    for broken in [data[:-1], data.replace(b'home-hero',b'home-herX')]:
        upload(broken)
        expect(other.get_by_role("status")).to_contain_text("破損")
    upload(data)
    expect(other.frame_locator('iframe').locator(OVERLAY)).to_have_count(1)
    geometry(other.frames[1], 200, "cover", offsets)
    other.get_by_text("下書きを保存する").click()
    other.get_by_text("保存した変更を比較する").click()
    again = export(other)
    geometry(other.frames[2], 200, "cover", offsets)
    _, restored = again[64:].split(b"\n", 1)
    assert restored == photo
    assert again == data
    assert sha256(PEAR.read_bytes()).digest() == before
    print("OK: hero isolation, drafts, PC/mobile full scroll, tamper rejection, cross-session round trip")


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=which("chromium"), args=["--no-sandbox"])
        for fixture in (PHOTO, LANDSCAPE):
            print(fixture, flush=True)
            run(browser, fixture)
