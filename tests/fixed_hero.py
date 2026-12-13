"""Render a reviewed layout from the exported settings in an isolated Next.js copy."""
import json
import os
from pathlib import Path
from shutil import copytree, copy2
import socket
from subprocess import Popen
from tempfile import TemporaryDirectory
from time import monotonic, sleep

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
SECTION = 'main section[aria-labelledby="home-title"]'


def fixed_page(page, base, approved=None):
    page.goto(base + "/")
    hero = page.locator(SECTION + " img")
    link = page.locator(SECTION + " a:has(img)")
    expect(hero).to_have_attribute("draggable", "false")
    expect(link).to_have_attribute("draggable", "false")
    expect(page.locator("[data-editor-slot],[data-comparison-slot]")).to_have_count(0)
    if approved:
        expect(hero).to_have_attribute("src", approved["src"])
    else:
        expect(hero).to_have_attribute("src", "/gallery/black-ground-botanical-works/001.jpg")
        expect(hero).to_have_css("object-fit", "contain")
        expect(hero).to_have_css("aspect-ratio", "3 / 4")
    page.evaluate("""() => {
      window.dragged = false;
      document.addEventListener("dragstart", () => window.dragged = true);
    }""")
    for width, height in [(1280, 900), (390, 844)]:
        page.set_viewport_size({"width": width, "height": height})
        link.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
        bounds = link.bounding_box()
        box = hero.bounding_box()
        if approved:
            frame = link.locator("span:has(img)")
            w,h,x,y = frame.evaluate("""el=>{
              const r=el.getBoundingClientRect();
              return [r.width-2*el.clientLeft,r.height-2*el.clientTop,
                      r.x+el.clientLeft,r.y+el.clientTop]
            }""")
            assert abs(box["x"]+box["width"]/2-x-w*(.5+approved["offsetX"]/100)) < .1
            assert abs(box["y"]+box["height"]/2-y-h*(.5+approved["offsetY"]/100)) < .1
            scale = max(w/approved["naturalWidth"], h/approved["naturalHeight"])*approved["fitPercent"]/100
            assert abs(box["width"]-approved["naturalWidth"]*scale) < .1
            assert abs(box["height"]-approved["naturalHeight"]*scale) < .1
        x,y = bounds["x"]+bounds["width"]*.55, bounds["y"]+bounds["height"]*.5
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(bounds["x"]-20, y+30, steps=10)
        page.mouse.up()
        assert not page.evaluate("window.dragged")
        assert hero.bounding_box() == box
        assert link.bounding_box() == bounds


def check_approved(browser, metadata, photo):
    settings = {k: metadata[k] for k in ("positionVersion", "offsetX", "offsetY", "fitPercent",
                                         "ratio", "fit", "paddingColor")}
    settings.update(src="/" + photo.relative_to(ROOT/"public").as_posix(), alt="Fixture",
                    naturalWidth=1800, naturalHeight=2400)
    with TemporaryDirectory() as folder:
        tmp = Path(folder)
        copytree(ROOT / "app", tmp / "app")
        for name in ("package.json", "tsconfig.json", "next.config.js", "next-env.d.ts"):
            copy2(ROOT/name, tmp/name)
        for name in ("node_modules", "public"):
            (tmp/name).symlink_to(ROOT/name, target_is_directory=True)
        source = tmp/"app/home-hero.ts"
        marker = "approvedHomeHero: ApprovedHero | null = null"
        assert marker in source.read_text()
        source.write_text(source.read_text().replace(marker, marker[:-4] + json.dumps(settings)))
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        process = Popen([str(ROOT/"node_modules/.bin/next"), "dev", "-H", "127.0.0.1", "-p", str(port)],
                        cwd=tmp, env={**os.environ, "NEXT_TELEMETRY_DISABLED":"1"})
        try:
            deadline = monotonic()+30
            while True:
                with socket.socket() as probe:
                    if probe.connect_ex(("127.0.0.1", port)) == 0:
                        break
                assert monotonic()<deadline and process.poll() is None
                sleep(.2)
            page = browser.new_page()
            fixed_page(page, f"http://127.0.0.1:{port}", settings)
            page.close()
            print("OK: approved placement on the isolated homepage at 1280 and 390 px")
        finally:
            process.terminate()
            process.wait(timeout=15)
