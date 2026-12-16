"""Phone-sized admin and direct drop on a real page. No successful storage writes."""

import base64
import re
import io
import os
import shutil
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright, expect

out = Path(os.environ.get("REVIEW_DIR", "artifacts/bulk"))
out.mkdir(parents=True, exist_ok=True)
url = "http://127.0.0.1:3047/ja/kanri-demo/visual/batch"
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=(
            None if os.getenv("GITHUB_ACTIONS") else shutil.which("chromium")
        )
    )
    page = browser.new_page(
        viewport=dict(width=390, height=844), has_touch=True, is_mobile=True
    )
    try:
        page.goto(url)
        page.get_by_role("button", name="スマホ", exact=True).tap()
        page.get_by_label("対象シリーズ").select_option("antique-botanical-studies")
        f = page.frame_locator('iframe[title="ページ全体"]')
        hero = f.locator(".featuredImage img")
        expect(hero).to_have_attribute("data-work-id", "MS-AT-001")
        hero.tap()
        expect(page.get_by_text("1 点選択中", exact=True)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.screenshot(path=out / "touch.jpg", quality=86)
        buf = io.BytesIO()
        Image.new("RGB", (32, 48), (95, 103, 12)).save(buf, "PNG")
        hero.evaluate(
            """(img,b64)=>{
          const dt=new DataTransfer();
          dt.items.add(new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],"review.png",{type:"image/png"}));
          img.dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,dataTransfer:dt}))
        }""",
            base64.b64encode(buf.getvalue()).decode(),
        )
        expect(page.locator('[role="status"]').first).to_contain_text("差替 1点")
        expect(hero).to_have_attribute("src", re.compile("^blob:"))
        page.get_by_role("button", name="取り消す", exact=True).tap()
        expect(hero).to_have_attribute(
            "src", "/gallery/antique-botanical-studies/001.jpg"
        )
        print("PASS mobile editor selection, direct drop, undo")
    except Exception:
        page.screenshot(path=out / "touch-failure.png")
        raise
    finally:
        browser.close()
