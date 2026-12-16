"""Verify additional languages and browser fallback without downloading a model."""
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(locale='ja-JP')
    page.add_init_script("Object.defineProperty(window,'Translator',{value:undefined})")
    page.goto('http://127.0.0.1:'+str(int(sys.argv[1]))+'/ja/kanri-demo/visual/multi')
    page.get_by_label("追加する言語コード").fill("ro")
    page.get_by_text("右側に言語を追加").click()
    expect(page.get_by_label("右の言語")).to_have_value("ro")
    page.get_by_text("日本語から翻訳").click()
    expect(page.locator("main [role=status]")).to_contain_text("端末内翻訳を利用できません")
    expect(page.locator("textarea").nth(3)).to_have_value("")
    page.locator("textarea").nth(3).fill("Flori")
    page.get_by_label("右の言語").select_option("ar")
    page.locator("textarea").nth(3).fill("أزهار")
    page.get_by_text("左右で比較する").click()
    f=page.frame_locator('iframe').last
    expect(f.locator("html")).to_have_attribute("dir","rtl",timeout=20000)
    expect(f.locator("[data-preview=title]")).to_have_text("أزهار")
    page.get_by_label("右の言語").select_option("ro")
    expect(page.locator("textarea").nth(3)).to_have_value("Flori")
    print("Manual translation, unsupported API, custom language and RTL verified")
    browser.close()
