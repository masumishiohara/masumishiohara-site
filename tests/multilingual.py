"""Run against local next dev only. Isolated Chromium profiles and disposable data."""
import re
import shutil
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE="http://127.0.0.1:"+str(int(sys.argv[1]))
OLD=BASE+"/ja/kanri-demo/visual"
URL=OLD+"/multi"
PW="not-a-real-key-2026"
LATIN="Pyrus  × 'Example' L."
LANGS=["ja","en","de","fr","es","zh-Hans","zh-Hant","ko","nl","it","pt"]


def visit(context, width, old=False):
    t=context.new_page()
    t.set_default_timeout(15000)
    t.set_viewport_size({"width":width,"height":900})
    t.on("pageerror",lambda e:errors.append(str(e)))
    t.on("dialog",lambda d:d.accept())
    t.goto(OLD if old else URL)
    if old:
        expect(t.locator("iframe")).to_have_count(1,timeout=30000)
        t.get_by_text("日英・多言語管理室を開く",exact=False).click()
    expect(t.locator("select").first).to_be_enabled(timeout=30000)
    expect(t.locator("select").first.locator("option")).to_have_count(179)
    assert t.evaluate("document.documentElement.scrollWidth")<=width
    return t


def backup(t):
    t.locator("summary").last.click()
    t.locator("input[type=password]").fill(PW)


def run(pw,root,attempt,width,work):
    def browser(name):
        return pw.chromium.launch_persistent_context(root+name,executable_path=shutil.which("chromium"),locale="ja-JP")
    first=browser("source")
    t=visit(first,width,True)
    choice=t.locator("select").first
    if work!="home":
        choice.select_option(work)
        expect(t.locator("select").last).to_be_enabled()
    t.get_by_text("未入力の言語に初期対訳案を追加").click()
    right=t.get_by_label("右の言語")
    for lang in LANGS[1:]:
        right.select_option(lang)
        assert all(t.locator("textarea:not([data-book])").nth(i).input_value().strip() for i in range(6))
        assert t.evaluate("document.documentElement.scrollWidth")<=width
    right.select_option("de")
    t.get_by_text("日本語から翻訳").click()
    expect(t.locator("main [role=status]")).to_contain_text("翻訳案を作成")
    t.get_by_placeholder("原本どおりに入力").fill(LATIN)
    t.locator("input[type=file]").first.set_input_files("public/botanical.jpg")
    expect(t.locator("main img").first).to_have_attribute("src",re.compile("^blob:"))
    t.locator("textarea:not([data-book])").first.fill("動作試験 <b>試作</b>")
    t.get_by_text("左右で比較する").click()
    for n in (390,1280):
        t.get_by_text(str(n)+"px",exact=True).click()
        for i in (0,1):
            frame=t.frame_locator("iframe").nth(i)
            expect(frame.locator("[data-preview=latin]")).to_have_text(LATIN,timeout=30000)
            assert frame.locator("[data-preview=latin]").text_content()==LATIN
            expect(frame.locator("[data-preview=title]")).to_have_text(t.locator("textarea:not([data-book])").nth(i*3).input_value())
            expect(frame.locator("script,a[href],[data-preview=title] b")).to_have_count(0)
            expect(frame.locator("[data-preview=photo]").first).to_have_attribute("src",re.compile("^blob:"))
            expect(t.locator("iframe").nth(i)).to_have_attribute("width",str(n))
        assert t.evaluate("document.documentElement.scrollWidth")<=width
    t.get_by_text("下書きを保存",exact=True).click()
    expect(t.locator("main [role=status]")).to_contain_text("保存しました")
    t.locator("textarea:not([data-book])").first.fill("履歴2")
    t.get_by_text("下書きを保存",exact=True).click()
    expect(t.locator("main [role=status]")).to_contain_text("保存しました")
    first.close()
    first=browser("source")
    t=visit(first,width)
    t.locator("select").first.select_option(work)
    expect(t.locator("textarea:not([data-book])").first).to_have_value("履歴2")
    backup(t)
    with t.expect_download() as download:
        t.get_by_text("暗号化してダウンロード").click()
    file=Path(root)/"test.msvault"
    download.value.save_as(file)
    assert LATIN.encode() not in file.read_bytes()
    first.close()
    other=browser("target")
    t=visit(other,width)
    backup(t)
    t.locator("input[type=file]").last.set_input_files(file)
    t.locator("input[type=password]").fill(PW+"x")
    t.get_by_text("照合して復元").click()
    expect(t.locator("main [role=status]")).to_contain_text("パスワードが違う")
    t.locator("input[type=password]").fill(PW)
    t.get_by_text("照合して復元").click()
    expect(t.locator("main [role=status]")).to_contain_text("2件の履歴")
    t.locator("select").first.select_option(work)
    expect(t.locator("textarea:not([data-book])").first).to_have_value("履歴2")
    expect(t.get_by_placeholder("原本どおりに入力")).to_have_value(LATIN)
    t.locator("summary").first.click()
    t.get_by_text("編集欄に読み込む").last.click()
    expect(t.locator("textarea:not([data-book])").first).to_have_value("動作試験 <b>試作</b>")
    other.close()
    assert not errors,errors
    print(attempt,width,work,"OK",flush=True)

errors=[]
with sync_playwright() as pw:
    for attempt,(width,work) in enumerate([(1280,"home"),(390,"MS-CS-001"),(320,"MS-CS-002")],1):
        with tempfile.TemporaryDirectory() as root:
            run(pw,root+"/",attempt,width,work)
