"""Audit rendered portfolio pairs. Run BASE_URL=http://127.0.0.1:3000 python tests/bilingual_review.py > report.json.

Requires Playwright for Python and Chromium. Optional WIDTHS=390,1440 and
ROUTES=/,/contact restrict the run. A filtered report is never a full audit.
"""
import json
import os
from pathlib import Path
import re
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, Error

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "app"
BASE = os.environ.get("BASE_URL", "http://127.0.0.1:3000").rstrip("/")
WIDTHS = [int(s) for s in os.environ.get("WIDTHS", "390,1440").split(",")]
INDEX = "/projects/botanical-portraits"
AUTHORED = {"/about", "/exhibitions", "/contact"}


def inventory():
    routes = set()
    for page in APP.rglob("page.tsx"):
        path = "/" + "/".join(page.parent.relative_to(APP).parts)
        if path == "/ja" or path.startswith("/ja/") or "[" in path or path == "/sanity-test":
            continue
        if "redirect(" not in page.read_text():
            routes.add(path)
    projects = (APP / "project-data.ts").read_text()
    routes.update("/projects/" + s for s in re.findall(r'slug: "([^"]+)"', projects))
    data = (APP / "work-series-data.ts").read_text()
    series = {}
    for slug, code in re.findall(r'slug: "([^"]+)",\s*code: "([^"]+)"', data):
        gallery = ROOT / "public" / "gallery" / slug
        series["/works/" + slug] = [
            [code + "-" + img.stem, "/" + img.relative_to(ROOT / "public").as_posix()]
            for img in sorted(gallery.glob("*.jpg"))
        ]
    if len(series) != 12 or sum(map(len, series.values())) != 178:
        raise ValueError("Source must have 12 series and 178 JPEGs")
    return sorted(routes.union(series)), series


def japanese(path):
    return "/ja" if path == "/" else "/ja" + path


# Wait for web fonts and image pixels, finish finite entrance animations
# before measuring. Test text ranges separately from document scrollWidth
# because the site has overflow-x:hidden on body.
MEASURE = r"""async () => {
  const all = q => [...document.querySelectorAll(q)];
  const images = [...document.images];
  images.forEach(i => i.loading = 'eager');
  await Promise.race([
    Promise.all([document.fonts.ready, ...images.map(i => i.decode().catch(() => {}))]),
    new Promise(resolve => setTimeout(resolve, 15000))
  ]);
  for (const a of document.getAnimations()) {
    if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish();
  }
  await new Promise(r => requestAnimationFrame(r));
  const W = document.documentElement.clientWidth;
  const overflow = [], local = [], prose = [];
  const main = document.querySelector('main');
  for (const t of all('body *:not(style,script,link,noscript)')) {
    const nodes = [...t.childNodes].filter(n => n.nodeType === 3 && n.data.trim());
    if (!nodes.length || !t.getClientRects().length || getComputedStyle(t).visibility === 'hidden') continue;
    if (t.clientWidth && t.scrollWidth > t.clientWidth + 2)
      local.push([t.tagName, t.innerText.slice(0,48), t.scrollWidth-t.clientWidth]);
    for (const n of nodes) {
      const range = new Range();
      range.selectNodeContents(n);
      const s = n.data.trim();
      for (const r of range.getClientRects()) {
        if (r.width && (r.left < -2 || r.right > W + 2))
          overflow.push([s.slice(0,48), Math.round(r.left), Math.round(r.right)]);
      }
      if (main?.contains(t) && /(?:[a-zA-Z]+[ ,.:;-]+){6}/.test(s) && !/[ぁ-龯]/.test(s))
        prose.push(s.slice(0,100));
    }
  }
  const links = q => all(q).filter(a => a.origin === location.origin &&
    !/\.(jpg|png|webp|pdf|jpeg|svg)$/i.test(a.pathname)).map(a => a.pathname);
  return {
    lang: document.documentElement.lang,
    switch: links('header a.languageSwitch'),
    visibleSwitch: !!document.querySelector('header a.languageSwitch')?.getClientRects().length,
    links: links('main a[href]'),
    title: document.querySelector('main h1')?.innerText,
    japanese: /[ぁ-んァ-ヺ一-龯]/.test(main?.innerText || ''),
    prose, overflow, local, width: document.documentElement.scrollWidth,
    broken: images.filter(i => !i.complete || !i.naturalWidth).map(i => i.getAttribute('src')),
    images: images.map(i => i.getAttribute('src')),
    imageStyle: images.map(i => [i.clientWidth, i.clientHeight, getComputedStyle(i).objectFit]),
    works: all('.thumbGrid a').map(a => [a.textContent.trim(), a.getAttribute('href')]),
    cards: all('.workCard').map(a => [a.querySelector('p')?.textContent, a.querySelector('img')?.getAttribute('src')]),
    series: links('.seriesGrid a'),
  };
}"""


def check(page, path, en, series, report):
    ja = path != en
    key = path
    errors = []
    rows = {}
    report["pages"][key] = rows
    def listener(error):
        errors.append(error)

    page.on("pageerror", listener)
    try:
        response = page.goto(BASE + path, wait_until="domcontentloaded", timeout=60000)
        if not response or response.status != 200 or urlsplit(page.url).path != path:
            report["failures"].append([key, "http", response.status if response else None, page.url])
        for width in WIDTHS:
            page.set_viewport_size({"width": width, "height": 900})
            row = page.evaluate(MEASURE)
            rows[width] = row
            targets = {en} if ja else {japanese(en)}
            issues = {
                "language": row["lang"] != ("ja" if ja else "en"),
                "switch": not row["visibleSwitch"] or len(row["switch"]) != 1 or row["switch"][0] not in targets,
                "text": not row.get("title") or (ja and not row["japanese"]),
                "width": row["width"] > width + 2 or bool(row["overflow"]),
                "broken": bool(row["broken"]),
                "localeLinks": ja and any(not link.startswith("/ja/") and link != "/ja" for link in row["links"]),
            }
            if en in series:
                expected = series[en]
                issues["workOrder"] = row["works"] != expected or row["cards"] != expected[1:]
                issues["photos"] = row["images"] != [expected[0][1]] + [x[1] for x in expected + expected[1:]]
            if en == INDEX:
                issues["index"] = row["series"] != [japanese(k) if ja else k for k in series]
            if ja:
                original = report["pages"][en].get(width)
                if original:
                    issues["imageOrder"] = row["images"] != original["images"]
                    if row["imageStyle"] != original["imageStyle"]:
                        report["review"].append([key, width, "imageStyle"])
                    def mapped(link):
                        return INDEX if link == "/ja/works" else link.removeprefix("/ja") or "/"
                    if [mapped(x) for x in row["links"]] != original["links"]:
                        dest = "review" if en in AUTHORED else "failures"
                        report[dest].append([key, width, "linkParity"])
                if row["prose"]:
                    report["review"].append([key, width, "English prose"])
            if row["local"] or row["overflow"]:
                print(key, width, "local", row["local"][:3], "overflow", row["overflow"][:3],
                      file=sys.stderr, flush=True)
            if row["local"]:
                report["review"].append([key, width, "local overflow"])
            for issue, failed in issues.items():
                if failed:
                    report["failures"].append([key, width, issue])
    except Error as exc:
        report["failures"].append([key, str(exc)[:250]])
    finally:
        page.remove_listener("pageerror", listener)
        for error in errors:
            report["failures"].append([key, "pageerror", str(error)[:150]])


def main():
    routes, series = inventory()
    if os.environ.get("ROUTES"):
        routes = os.environ["ROUTES"].split(",")
    report = {"base": BASE, "routes": routes, "widths": WIDTHS, "pages": {}, "failures": [], "review": []}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"))
        page = browser.new_page(reduced_motion="reduce")
        if INDEX in routes:
            response = page.request.get(BASE + "/ja/works")
            report["alias"] = [response.status, urlsplit(response.url).path]
            if report["alias"] != [200, japanese(INDEX)]:
                report["failures"].append(["/ja/works", "redirect"])
        for i, en in enumerate(routes, start=1):
            first = len(report["failures"])
            for path in [en, japanese(en)]:
                check(page, path, en, series, report)
            print(i, en, report["failures"][first:], file=sys.stderr, flush=True)
        browser.close()
    print(json.dumps(report, ensure_ascii=False))
    return int(bool(report["failures"]))


if __name__ == "__main__":
    sys.exit(main())
