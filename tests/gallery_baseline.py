"""Full-page regression references from the actual local public routes (no admin iframe)."""

import json
import os
import re
import shutil
from pathlib import Path
from loaded_photos import await_photos
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:3047"
out = Path(os.environ.get("REVIEW_DIR", "artifacts/bulk")) / "baseline"
out.mkdir(parents=True, exist_ok=True)
routes = [
    s or "/" for s in re.findall(r'route: "(.*?)"', Path("app/sitemap.ts").read_text())
]
routes.extend(["/ja", "/ja/about", "/ja/exhibitions", "/ja/contact"])
routes.extend(
    "/works/" + s
    for s in re.findall('slug: "([^"]+)"', Path("app/work-series-data.ts").read_text())
)
report = {}
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=(
            None if os.getenv("GITHUB_ACTIONS") else shutil.which("chromium")
        )
    )
    for width, height in [(1280, 900), (390, 844)]:
        page = browser.new_page(
            viewport=dict(width=width, height=height),
            has_touch=width == 390,
            is_mobile=width == 390,
        )
        for route in routes:
            resp = page.goto(base + route, wait_until="domcontentloaded")
            assert resp.ok, route
            page.locator("main").first.wait_for()
            await_photos(page,"html")
            name = str(width) + "-" + (route[1:].replace("/", "-") or "home")
            report[name] = page.evaluate(
                """()=>[innerWidth,document.documentElement.scrollWidth, document.documentElement.scrollHeight,document.images.length]"""
            )
            assert report[name][0] == report[name][1], (route, report[name])
            if route.startswith("/works/"):
                # DOMContentLoaded and complete image decoding do not guarantee
                # that Next's external CSS has finished loading on a cold CI run.
                # Retry computed style, but fail with the route if it never matches.
                page.wait_for_function(
                    """() => {
                      const imgs = [...document.querySelectorAll('.featuredImage img,.workCard img')];
                      return imgs.length > 0 &&
                        imgs.every(img => getComputedStyle(img).objectFit === 'contain');
                    }""",
                    timeout=15000,
                )
            page.screenshot(path=out / (name + ".jpg"), full_page=True, quality=76)
            if route == "/" and width == 390:
                link = page.get_by_role("link", name="日本語サイト", exact=True)
                expect(link).to_be_in_viewport(ratio=0.95)
                link.tap()
                page.wait_for_url(base + "/ja")
        page.close()
        print(width, len(routes), "full pages", flush=True)
    browser.close()
(out / "sizes.json").write_text(json.dumps(report, indent=2))
