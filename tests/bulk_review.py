"""Real Chromium, isolated browser storage and synthetic uploads, loopback only."""

import base64
import hashlib
import io
import json
import os
import shutil
import traceback
import subprocess
import tempfile
import sys
from pathlib import Path

from loaded_photos import await_photos
from PIL import Image
from playwright.sync_api import sync_playwright, expect

out = Path(os.environ.get("REVIEW_DIR", "artifacts/bulk"))
out.mkdir(parents=True, exist_ok=True)
url = "http://127.0.0.1:3047/ja/kanri-demo/visual/batch"
series = "antique-botanical-studies"
steps = []
errors = []


def passed(name):
    print("PASS", name, flush=True)
    steps.append(name)


def photo(i, name=None):
    b = io.BytesIO()
    Image.new("RGB", (80, 100), (i % 256, i // 256, 88)).save(b, "PNG")
    return {
        "name": (name or f"trial-{i}") + ".png",
        "mimeType": "image/png",
        "buffer": b.getvalue(),
    }


def capture(page, name):
    board = page.locator("[data-pages]")
    # Preserve viewport-based max heights, then expose the full documents for a single screenshot.
    await_photos(page, "[data-pages] iframe")
    board.evaluate("""b=>{
      for(const f of b.querySelectorAll('iframe')){
        const d=f.contentDocument;
        const hero=d.querySelector('.featuredImage img');
        hero.style.maxHeight=f.contentWindow.getComputedStyle(hero).maxHeight;
        f.contentWindow.scrollTo(0,0);
        const h=d.documentElement.scrollHeight;
        f.style.height=h+'px';
        f.parentElement.style.height=Math.ceil(f.getBoundingClientRect().height)+'px';
      }
    }""")
    board.screenshot(path=out / (name + ".jpg"), quality=88)


def review(page):
    page.set_default_timeout(12000)
    expect.set_options(timeout=12000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    status = page.locator('[role="status"]').first

    def label(key):
        return page.get_by_label(key, exact=True)

    def click(key):
        page.get_by_role("button", name=key, exact=True).click()

    def state(value):
        expect(status).to_contain_text(value, timeout=90000)

    def total(n):
        expect(page.get_by_text(f"13 系列 ／ {n} 点", exact=True)).to_be_visible()

    def frame(title="ページ全体"):
        return page.frame_locator(f'iframe[title="{title}"]')

    def add(items):
        label("一括画像").set_input_files(items)

    def save():
        click("一括保存")
        state("一括保存しました")

    state("作品を選ぶ")
    expect(page.get_by_text("12 系列 ／ 178 点", exact=True)).to_be_visible()
    page.get_by_text("プロジェクト追加", exact=True).click()
    for key, value in [
        ("新規コード", "QA47"),
        ("新規英語名", "Browser test"),
        ("新規日本語名", "隔離検証"),
    ]:
        label(key).fill(value)
    click("プロジェクトを作成")
    total(178)
    for n in (1, 10, 50, 100):
        items = [photo(i) for i in range(n)]
        if n == 100:
            label("一括画像").evaluate(
                """(input,files)=>{
              const dt=new DataTransfer()
              for(const [name,str] of files) dt.items.add(new File(
                [Uint8Array.from(atob(str),c=>c.charCodeAt(0))],name,{type:'image/png'}))
              input.parentElement.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}))
            }""",
                [[f["name"], base64.b64encode(f["buffer"]).decode()] for f in items],
            )
        else:
            add(items)
        state(f"追加 {n}点")
        total(178 + n)
        if n > 1:
            click("解除")
            click(f"{n}点選択")
            expect(page.get_by_text(f"{n} 点選択中", exact=True)).to_be_visible()
        expect(frame().locator(".thumb img")).to_have_count(n)
        passed(f"register and select {n}, total {178+n}")
        if n != 100:
            click("取り消す")
            total(178)
    page.evaluate("scrollTo(0,0)")
    page.screenshot(path=out / "bulk.jpg", quality=88)
    click("解除")
    page.get_by_text("表計算ソフトからまとめて貼り付け").click()
    label("一括編集データ").fill(
        "QA47-003\tThree\tThird caption\nQA47-004\tFour\tFourth caption"
    )
    page.get_by_test_id("confirm-overwrites").check()
    click("英語の表を反映")
    expect(label("タイトル QA47-003")).to_have_value("Three")
    expect(label("キャプション QA47-004")).to_have_value("Fourth caption")
    passed("spreadsheet paste by work ID")
    for i in (1, 2):
        label(f"キャプション QA47-00{i}").fill("Study " + str(i))
        label(f"QA47-00{i}").check()
    click("一括差替")
    add([photo(202, "QA47-002"), photo(201, "QA47-001")])
    state("差替 2点")
    expect(frame().locator(".featuredText span")).to_have_text("Study 1")
    expect(frame().locator(".workCard span").first).to_have_text("Study 2")

    def pixels():
        return (
            frame()
            .locator(".thumb img")
            .evaluate_all("""async imgs=>Promise.all(imgs.slice(0,2).map(async i=>{
          i.loading='eager'; await i.decode();const c=document.createElement('canvas').getContext('2d');
          c.drawImage(i,0,0);return c.getImageData(0,0,1,1).data[0]}))""")
        )

    page.wait_for_function(
        """()=>document.querySelector('iframe')?.contentDocument.querySelector('.featuredImage img')?.src===
    document.querySelector('[data-id="QA47-001"] img')?.src"""
    )
    assert pixels() == [201, 202]
    click("日本語")
    label("キャプション QA47-001").fill("試験作品一")
    expect(frame().locator(".featuredText span")).to_have_text("試験作品一")
    click("EN")
    expect(frame().locator(".featuredText span")).to_have_text("Study 1")
    passed("reverse filename mapping, replacement pixels, captions, EN/JA")
    click("非公開にする")
    expect(frame().locator(".thumb img")).to_have_count(98)
    click("取り消す")
    click("やり直す")
    expect(frame().locator(".thumb img")).to_have_count(98)
    click("取り消す")
    click("10点選択")
    label("移動・複製先").select_option(series)
    click("複製")
    total(288)
    click("取り消す")
    label("対象シリーズ").select_option("qa47")
    click("10点選択")
    click("系列間移動")
    expect(frame().locator(".thumb img")).to_have_count(17)
    click("取り消す")
    expect(frame().locator(".thumb img")).to_have_count(7)
    passed("visibility, duplication, series move, undo and redo")
    save()
    page.reload()
    state("前回の下書き")
    total(278)
    label("対象シリーズ").select_option("qa47")
    expect(frame().locator(".thumb img")).to_have_count(100)
    assert pixels() == [201, 202]
    add([photo(301), photo(201)])
    state("成功 1 ・ 失敗 1")
    total(278)
    label("失敗分の再選択").set_input_files([photo(302)])
    state("追加 2点")
    total(280)
    click("取り消す")
    total(278)
    passed("save / reload, duplicate rollback and retry failed only")
    label("対象シリーズ").select_option(series)
    for i in (2, 3):
        frame().locator(f'.thumb img[data-work-id="MS-AT-00{i}"]').click()
    expect(page.get_by_text("2 点選択中", exact=True)).to_be_visible()
    click("選択順を移動")
    label("キャプション MS-AT-002").fill("Draft review · Study 02")
    label("キャプション MS-AT-003").fill("Draft review · Study 03")
    click("変更前後を比較")
    for device, width in [("PC", 1280), ("スマホ", 390)]:
        click(device)
        for title, i in [("変更前", 1), ("変更後", 2)]:
            f = frame(title)
            expect(f.locator(".featuredImage img")).to_have_attribute(
                "data-work-id", f"MS-AT-00{i}"
            )
            expect(page.locator(f'iframe[title="{title}"]')).to_have_css(
                "width", str(width) + "px"
            )
            assert f.locator("html").evaluate("h=>h.scrollWidth<=h.clientWidth")
            assert f.locator(".featuredImage img,.workCard img").evaluate_all(
                "imgs=>imgs.every(i=>getComputedStyle(i).objectFit==='contain')"
            )
        expect(frame("変更後").locator(".featuredText span")).to_have_text(
            "Draft review · Study 02"
        )
        capture(page, "pc" if width == 1280 else "phone")
        passed(f"direct selection, reorder, full comparison at {width}")
    label("比較範囲").select_option("project")
    label("表示ページ").select_option("/projects/botanical-portraits")
    for title, n in [("変更前", 12), ("変更後", 13)]:
        expect(frame(title).locator(".seriesCard")).to_have_count(n)
    label("比較範囲").select_option("site")
    routes = (
        label("表示ページ").locator("option").evaluate_all("os=>os.map(o=>o.value)")
    )
    assert len(routes) == 31
    for route in routes:
        label("表示ページ").select_option(route)
        expect(frame("変更後").locator("main")).to_be_attached()
        if route.startswith("/works/"):
            expect(frame("変更後").locator(".thumb").first).to_be_attached()
    passed("project index and 31 managed pages")
    click("編集に戻る")
    label("表示ページ").select_option("/about")
    frame().locator("main [data-text-key]").first.click()
    label("ページ本文").fill("Page text review")
    expect(frame().locator("main [data-text-key]").first).to_have_text(
        "Page text review"
    )
    click("取り消す")
    expect(frame().locator("main [data-text-key]").first).not_to_have_text(
        "Page text review"
    )
    passed("edit and revert real About page")
    # Automatic local save can legitimately complete during the preceding
    # full-page review. Create a fresh unsaved edit for this abort check.
    frame().locator("main [data-text-key]").first.click()
    label("ページ本文").fill("一時的な保存失敗検証用の文章")
    old_history_count = label("変更履歴").locator("option").count()
    page.evaluate(
        """()=>{const put=IDBObjectStore.prototype.put; IDBObjectStore.prototype.put=function(...args){
        IDBObjectStore.prototype.put=put;this.transaction.abort()}}"""
    )
    click("一括保存")
    state("保存失敗")
    expect(label("変更履歴").locator("option")).to_have_count(old_history_count)
    save()
    click("一括公開の確認")
    page.context.set_offline(True)
    click("検証して確認版に一括公開")
    state("保存失敗")
    expect(page.get_by_role("button", name="公開済みの確認版を読む")).to_be_disabled()
    page.context.set_offline(False)
    click("検証して確認版に一括公開")
    state("確認版に一括公開しました")
    with page.expect_download() as dl:
        click("承認用ファイルを書き出す")
    data = dl.value.path().read_bytes()
    header, body = data[64:].split(b"\n", 1)
    assert hashlib.sha256(header).hexdigest().encode() == data[:64]
    manifest = json.loads(header)
    assert len(manifest["assets"]) == 278
    for a in manifest["assets"]:
        if a["size"]:
            assert hashlib.sha256(body[: a["size"]]).hexdigest() == a["sha256"]
            body = body[a["size"] :]
    assert not body
    with tempfile.TemporaryDirectory() as temp:
        dest = Path(temp) / "approval"
        command = [
            sys.executable,
            "scripts/prepare_gallery.py",
            str(dl.value.path()),
            str(dest),
        ]
        subprocess.run(command, check=True)
        docs = json.loads((dest / "sanity-mapping.json").read_text())
        assert len(docs) == 291 and not any(row["published"] for row in docs)
        assert len(list((dest / "assets").iterdir())) == 100
        corrupt = Path(temp) / "damaged"
        corrupt.write_bytes(data[:-1])
        result = subprocess.run(
            [*command[:2], str(corrupt), str(dest) + "2"], capture_output=True
        )
        assert result.returncode and not Path(str(dest) + "2").exists()
    passed("offline draft mapping, corrupt release rejected")
    passed("transaction abort, offline publish blocked, retry + 278 asset manifest")
    click("履歴を復元")
    expect(page.get_by_text("12 系列 ／ 178 点", exact=True)).to_be_visible()
    click("公開済みの確認版を読む")
    total(278)
    label("対象シリーズ").select_option(series)
    expect(frame().locator(".featuredText span")).to_have_text(
        "Draft review · Study 02"
    )
    passed("baseline and saved release restoration")
    assert not errors, errors


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=(
            None if os.getenv("GITHUB_ACTIONS") else shutil.which("chromium")
        )
    )
    context = browser.new_context(viewport={"width": 1440, "height": 960})
    context.tracing.start(screenshots=True, snapshots=True)
    page = context.new_page()
    try:
        review(page)
        context.tracing.stop()
    except Exception:
        errors.append(traceback.format_exc())
        print(page.locator("body").inner_text()[:400], flush=True)
        page.screenshot(path=out / "failure.png")
        context.tracing.stop(path=out / "failure.zip")
        raise
    finally:
        (out / "results.json").write_text(
            json.dumps(
                dict(browser=browser.version, passed=steps, errors=errors),
                ensure_ascii=False,
                indent=2,
            )
        )
        browser.close()
