"""Regression checks for stale tabs, conflicting IDs and unintended clipping."""

import shutil
import os
from playwright.sync_api import sync_playwright, expect
import re

with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=(
            None if os.getenv("GITHUB_ACTIONS") else shutil.which("chromium")
        )
    )
    ctx = b.new_context()
    url = "http://127.0.0.1:3047/ja/kanri-demo/visual/batch"

    def open_editor():
        p = ctx.new_page()
        p.goto(url)
        expect(p.locator('[role="status"]').first).to_contain_text(
            "作品を選ぶ", timeout=20000
        )
        p.get_by_label("対象シリーズ").select_option("antique-botanical-studies")
        expect(p.frame_locator("iframe").locator(".thumb img")).to_have_count(7)
        return p

    first = open_editor()
    old = open_editor()
    first.get_by_label("キャプション MS-AT-002").fill("MS-AT-003")
    expect(first.locator("summary").filter(has_text="エラー").first).to_contain_text(
        "エラー 1 件"
    )
    first.get_by_label("キャプション MS-AT-002").fill("saved in first tab")
    first.get_by_role("button", name="一括保存", exact=True).click()
    expect(first.locator('[role="status"]').first).to_contain_text("一括保存しました")
    old.get_by_label("キャプション MS-AT-002").fill("stale tab")
    old.get_by_role("button", name="一括保存", exact=True).click()
    expect(old.locator('[role="status"]').first).to_contain_text("別タブで更新済み")
    first.reload()
    expect(first.locator('[role="status"]').first).to_contain_text("前回の下書き")
    first.get_by_label("対象シリーズ").select_option("antique-botanical-studies")
    expect(first.get_by_label("キャプション MS-AT-002")).to_have_value(
        "saved in first tab"
    )
    print("PASS mismatched ID, conflict blocked, first writer retained", flush=True)

    def crop(route):
        r = route.fetch()
        html = r.text()
        assert "object-fit:contain" in html
        route.fulfill(
            response=r, body=html.replace("object-fit:contain", "object-fit:cover")
        )

    first.route("**/works/canvas-botanical-studies", crop)
    first.reload()
    expect(first.locator('[role="status"]').first).to_contain_text("前回の下書き")
    expect(first.locator("summary").filter(has_text="エラー").first).to_have_text(
        re.compile("エラー [1-9]\\d* 件.*"), timeout=12000
    )
    expect(
        first.get_by_role("button", name="一括公開の確認", exact=True)
    ).to_be_disabled()
    print("PASS unintended object-fit cover blocked")
    b.close()
