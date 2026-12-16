"""One read-only Chromium pass. Run python tests/bilingual.py URL --out qa.json.

Supply --csv if the preserved docs/dec14-check/qa/preview.csv is elsewhere.
The checks flag possible leftover prose for human review, not taxonomic corrections.
"""
import argparse
import asyncio
import csv
import hashlib
import json
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from playwright.async_api import async_playwright


def japanese(route):
    return "/ja" if route == "/" else "/ja" + route


def manifest(path):
    with path.open(encoding="utf-8-sig") as stream:
        pages = {r["path"]: int(r["imageCount"]) for r in csv.DictReader(stream)
                 if not r["path"].startswith("/ja") and r["path"] != "/sanity-test"}
    if len(pages) != 42 or "/" not in pages:
        raise ValueError("Expected the 42 public English routes from preview.csv")
    return pages


SNAPSHOT = r"""async () => {
  const all = s => [...document.querySelectorAll(s)];
  const root = document.documentElement, main = document.querySelector('main');
  const local = url => {
    const u = new URL(url,location.href);
    return u.origin === location.origin ? u.pathname + u.search + u.hash : u.href;
  };
  for (const i of document.images) i.loading = 'eager';
  await document.fonts.ready;
  const images = [...document.images];
  await Promise.race([Promise.all(images.map(i => i.complete ? null : new Promise(resolve => {
    i.addEventListener('load',resolve,{once:true});
    i.addEventListener('error',resolve,{once:true});
  }))), new Promise(resolve=>setTimeout(resolve,12000))]);
  await new Promise(resolve => requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const overflow = [], clipped = [], text = [];
  const tree = document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (tree.nextNode()) {
    const node=tree.currentNode, el=node.parentElement, s=node.nodeValue.trim();
    if (!s || el.closest('script,style,noscript,template,svg') || !el.getClientRects().length ||
        getComputedStyle(el).visibility==='hidden') continue;
    range.selectNodeContents(node);
    const lines=[...range.getClientRects()].filter(r => r.width>0 && r.height>0);
    if (!lines.length) continue;
    if (!el.closest('.languageSwitch')) text.push(s);
    for (const r of lines) {
      if (r.left < -1 || r.right > innerWidth+1)
        overflow.push([s.slice(0,100),Math.round(r.left),Math.round(r.right)]);
      for(let p=el;p && p!==document.body;p=p.parentElement) {
        if(!['hidden','clip'].includes(getComputedStyle(p).overflowX)) continue;
        const b=p.getBoundingClientRect();
        if(r.left < b.left-2 || r.right > b.right+2) {
          clipped.push([s.slice(0,100),p.tagName,p.className,Math.round(r.left),Math.round(r.right)]);
          break;
        }
      }
    }
  }
  const shape = all('header,nav,main,main *,footer').filter(e=>!e.closest('style,script,svg,noscript,template'));
  const blocks = [], grid = [];
  for(const el of shape) {
    const cs=getComputedStyle(el), r=el.getBoundingClientRect();
    if (cs.display.includes('grid')) grid.push([el.tagName,cs.gridTemplateColumns.split(' ').length]);
    if (el.matches('header,nav,main,section,article,figure,footer,img,h1,h2')) {
      blocks.push([el.tagName,cs.display,Math.round(r.x),Math.round(r.width),Math.round(r.height),
                   cs.objectFit,cs.objectPosition,cs.fontSize,cs.lineHeight]);
    }
  }
  const sw=all('a.languageSwitch');
  return {path:location.pathname,lang:root.lang,translate:root.getAttribute('translate'),
    main:main?.innerText || '',height:root.scrollHeight,width:root.scrollWidth,
    text,overflow,clipped,grid,blocks,structure:shape.map(e=>[e.tagName,e.childElementCount]),
    switches:sw.map(a=>local(a.href)),
    links:all('a[href]:not(.languageSwitch)').map(a=>local(a.href)),
    anchors:all('main [id^="work-"]').map(e=>e.id),
    latin:text.filter(t=>/^(Malus|Prunus|Pyrus|Vitis) [a-z]+$/.test(t)),
    images:images.map(i=>[local(i.currentSrc||i.src),i.naturalWidth,i.naturalHeight]),
    broken:images.filter(i=>!i.complete||!i.naturalWidth||!i.naturalHeight).map(i=>local(i.src))};
}"""


def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False).encode()).hexdigest()


def inspect(data, lang, route, target, count, errors):
    body = data.pop("main")
    data["mainSHA256"] = digest(body)
    text = data.pop("text")
    data["structureSHA256"] = digest(data.pop("structure"))
    if data["lang"] != lang or data["path"] != route:
        errors.append(f"{lang}: wrong lang or path")
    if not body.strip() or "\ufffd" in body:
        errors.append(f"{lang}: empty or invalid main")
    if data["switches"] != [target]:
        errors.append(f"{lang}: language switch should lead to {target}")
    if data["broken"] or len(data["images"]) != count:
        errors.append(f"{lang}: broken images or image count differs from {count}")
    if data["overflow"] or data["width"] > data["viewport"] or data["clipped"]:
        errors.append(f"{lang}: horizontal overflow or clipped text")
    if lang == "ja" and not re.search("[ぁ-ヿ一-鿿]", body):
        errors.append("ja: no Japanese in main")
    if lang == "en" and not re.search("[a-zA-Z]{3}", body):
        errors.append("en: no English in main")
    pattern = r"[A-Za-z]{3,}" if lang == "ja" else "[ぁ-ヿ一-鿿]"
    data["languageReview"] = sorted(set(t for t in text if re.search(pattern, t)))


def compare(row, pages):
    en, ja = row["en"], row["ja"]
    for key in ("structureSHA256", "images", "grid", "anchors", "latin"):
        if en[key] != ja[key]:
            row["errors"].append(f"mismatch: {key}")
    expected = []
    for link in en["links"]:
        url = urlsplit(link)
        if link.startswith("/") and url.path in pages:
            link = japanese(url.path) + link[len(url.path):]
        elif link.startswith("/") and not Path(url.path).suffix:
            row["errors"].append("unknown English route: " + url.path)
        expected.append(link)
    if ja["links"] != expected:
        row["errors"].append("mismatch: link destinations or order")
        row["expectedLinks"] = expected
    # Natural wrapping can affect text heights and inline widths. Keep these
    # differences for review, but require stable image geometry and fit.
    differences = []
    for index, (a, b) in enumerate(zip(en["blocks"], ja["blocks"])):
        if a[:2] != b[:2]:
            row["errors"].append(f"block {index}: element or display changed")
        elif a[0] == "IMG" and (a[5:7] != b[5:7] or
                               any(abs(x-y) > 2 for x,y in zip(a[2:5], b[2:5]))):
            row["errors"].append(f"image geometry changed at block {index}")
        elif a[2:4] != b[2:4] or a[7:] != b[7:]:
            differences.append(index)
    row["layoutReview"] = differences


async def switch(page, base, target, lang, row):
    button = page.locator("a.languageSwitch:visible")
    try:
        if await button.count() != 1 or await button.evaluate("a=>a.href") != base + target:
            raise ValueError("missing, ambiguous, or incorrect switch")
        await button.click(timeout=4000)
        await page.wait_for_url(base + target, timeout=4500)
        await page.wait_for_selector(f'html[lang="{lang}"] main', timeout=3500)
        row["clicks"].append(target)
    except Exception as exc:
        row["errors"].append(f"switch to {target}: {str(exc)[:200]}")
        # Inspect both pages even if the forward switch is faulty.
        if lang == "ja":
            await page.goto(base + target)


async def pair(context, base, route, width, pages, captures):
    dest = japanese(route)
    row = dict(route=route, width=width, errors=[], clicks=[], responses=[])
    errors = row["errors"]
    page = await context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)[:240]))
    page.on("console", lambda msg: errors.append(msg.text[:240]) if msg.type == "error" else None)

    def record(response):
        if response.request.resource_type == "document":
            row["responses"].append([response.url, response.status])
        if response.status >= 400:
            errors.append(f"{response.status} {response.url}")

    page.on("response", record)
    try:
        await page.goto(base + route)
        for lang, path, target in [("en", route, dest), ("ja", dest, route)]:
            await page.mouse.move(1, 1)
            await page.wait_for_load_state("load")
            data = row[lang] = await page.evaluate(SNAPSHOT)
            data["viewport"] = width
            inspect(data, lang, path, target, pages[route], errors)
            if captures:
                await page.screenshot(path=captures / f"{list(pages).index(route)}-{width}-{lang}.jpg",
                                      full_page=True, quality=73, animations="disabled")
            await switch(page, base, target, "ja" if lang == "en" else "en", row)
        compare(row, pages)
        if row["clicks"] == [dest, route]:
            if digest(await page.locator("main").inner_text()) != row["en"]["mainSHA256"]:
                errors.append("English text changed on return")
    except Exception as exc:
        errors.append(str(exc)[:350])
    finally:
        await page.close()
    return row


async def run(args):
    pages = manifest(args.csv)
    base = args.url.rstrip("/")
    report = dict(url=base, started=datetime.now(timezone.utc).isoformat(), pairs=[])
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=shutil.which("chromium"))
        report["chromium"] = browser.version
        for width, height in ((390, 844), (1280, 900)):
            context = await browser.new_context(viewport=dict(width=width, height=height),
                                                locale="ja-JP", reduced_motion="reduce")
            sem = asyncio.Semaphore(args.jobs)

            async def guarded(route):
                async with sem:
                    return await pair(context, base, route, width, pages, args.captures)

            rows = await asyncio.gather(*(guarded(route) for route in pages))
            report["pairs"].extend(rows)
            await context.close()
        await browser.close()
    rows = report["pairs"]
    report["summary"] = dict(pairs=len(rows), failures=sum(bool(r["errors"]) for r in rows),
                             successfulClicks=sum(len(r["clicks"]) for r in rows),
                             screens=sum(lang in r for r in rows for lang in ("en","ja")),
                             layoutReviewPairs=sum(bool(r.get("layoutReview")) for r in rows),
                             languageReviewScreens=sum(bool(r.get(l,{}).get("languageReview"))
                                                       for r in rows for l in ("ja","en")))
    report["ended"] = datetime.now(timezone.utc).isoformat()
    args.out.write_text(json.dumps(report, ensure_ascii=False), encoding="utf-8")
    for row in rows:
        if row["errors"]:
            print(row["route"], row["width"], row["errors"][:4])
    print(report["summary"])
    return int(report["summary"]["failures"] > 0)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--csv", type=Path, default=Path(__file__).with_name("bilingual-pages.csv"))
    parser.add_argument("--out", type=Path, default=Path("bilingual.json"))
    parser.add_argument("--captures", type=Path)
    parser.add_argument("--jobs", type=int, default=4, choices=range(1, 17))
    raise SystemExit(asyncio.run(run(parser.parse_args())))
