"""Local Chromium smoke test. Uses fresh contexts and the repository's own photographs."""
from hashlib import sha256
import json
import os
from pathlib import Path
from shutil import which

from playwright.sync_api import expect, sync_playwright

URL = f"http://localhost:{int(os.environ.get('PORT', '3000'))}/ja/kanri-demo/visual"
GALLERY = Path(__file__).resolve().parents[1] / 'public/gallery/black-ground-botanical-works'
PHOTO = GALLERY / '009.jpg'
PEAR = GALLERY / '001.jpg'
HERO = '[data-editor-slot="home-hero"]'
OVERLAY = '[data-comparison-slot="home-hero"]'


def export(page):
    with page.expect_download() as pending:
        page.get_by_text("更新ファイルを書き出す").click()
    return pending.value.path().read_bytes()


def check_pair(page, width, originals):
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
    page.get_by_text("末尾", exact=True).click()
    for frame in (left, right):
        frame.wait_for_function("scrollY+innerHeight>=document.documentElement.scrollHeight-2")
    page.get_by_text("先頭", exact=True).click()
    for frame in (left, right):
        frame.wait_for_function("scrollY===0")
    page.get_by_text("メイン作品", exact=True).click()
    if os.getenv("CAPTURE"):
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


def run(browser):
    before = sha256(PEAR.read_bytes()).digest()
    editor = browser.new_page(viewport={"width": 1600, "height": 1050})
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
    editor.get_by_label("写真を選ぶ").set_input_files(PHOTO)
    editor.get_by_label("表示枠の縦横比").select_option("4 / 3")
    editor.get_by_label("フィット").select_option("cover")
    editor.get_by_label("余白色").fill("#112233")
    for label, value in zip(["倍率", "横位置", "縦位置"], ["115", "20", "-15"]):
        editor.get_by_label(label).fill(value)
    editor.get_by_text("下書きを保存する").click()
    expect(editor.get_by_text("保存した変更を比較する", exact=False)).to_be_visible()
    editor.reload()
    editor.get_by_text("下書きを復元する").click()
    expect(editor.frame_locator('iframe').locator(OVERLAY)).to_have_count(1)
    editor.get_by_text("保存した変更を比較する").click()
    expect(editor.locator("iframe")).to_have_count(2)
    check_pair(editor, 1280, originals)
    editor.get_by_text("スマートフォン", exact=True).click()
    check_pair(editor, 390, originals)
    data = export(editor)
    assert sha256(data[64:]).hexdigest().encode() == data[:64]
    header, photo = data[64:].split(b"\n", 1)
    info = json.loads(header)
    assert info['slotId'] == 'home-hero' and len(info['commit']) == 40
    assert photo == PHOTO.read_bytes() and sha256(photo).hexdigest() == info['sha256']
    assert [info[k] for k in ('fitPercent','offsetX','offsetY','fit','ratio','paddingColor')] == [115,20,-15,'cover','4 / 3','#112233']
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
    other.get_by_text("下書きを保存する").click()
    other.get_by_text("保存した変更を比較する").click()
    again = export(other)
    h, restored = again[64:].split(b"\n", 1)
    assert restored == photo
    assert again == data
    assert sha256(PEAR.read_bytes()).digest() == before
    print("OK: hero isolation, drafts, PC/mobile full scroll, tamper rejection, cross-session round trip")


if __name__ == "__main__":
    with sync_playwright() as p:
        run(p.chromium.launch(executable_path=which("chromium"), args=["--no-sandbox"]))
