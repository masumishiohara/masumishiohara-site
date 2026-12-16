"""Read-only public portfolio QA. Run once per viewport against a production build.

python tests/public_languages.py http://127.0.0.1:3570 --width 390 --out /tmp/public390.json
Requires Python Playwright and Chromium. Does not visit the private editor.
"""

import argparse
import asyncio
import hashlib
import json
import shutil
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from playwright.async_api import async_playwright

from bilingual import SNAPSHOT, manifest

HERE = Path(__file__).resolve().parent
LANGUAGES = "en ja de fr es zh-Hans zh-Hant ko nl it pt ar hi id ru".split()
INDEX = "/projects/botanical-portraits"


def pages():
    routes = json.loads((HERE.parent / "app/i18n/routes.json").read_text(encoding="utf-8"))
    counts = manifest(HERE / "bilingual-pages.csv")
    paths = [p for p in routes if p in ("/", INDEX) or p.startswith("/works/")]
    if len(paths) != 14 or len(set(paths)) != 14 or not {"/", INDEX} <= set(paths):
        raise ValueError("Expected home, index and 12 distinct series")
    return {p: counts[p] for p in paths}


def local(path, lang):
    if lang == "en":
        return path
    return "/" + lang + ("" if path == "/" else path)


# The shared bilingual snapshot eagerly loads all lazy images, waits for fonts
# and two paint frames and checks visible text ranges even inside clipped cards.
EXTRA = """() => ({
  direction: getComputedStyle(document.documentElement).direction,
  css: [...document.querySelectorAll('link[rel=stylesheet]')].map(node => !!node.sheet),
  works: [...document.querySelectorAll('.thumbGrid .thumb span')].map(e => e.textContent.trim()),
  cards: [...document.querySelectorAll('.seriesCard a')].map(e => e.getAttribute('href')),
  missingAlt: [...document.querySelectorAll('main img')].filter(e => !e.alt.trim()).length
})"""


async def inspect_page(context, base, path, lang, count, width):
    target = local(path, lang)
    row = dict(path=target, route=path, language=lang, errors=[])
    errors = row["errors"]
    page = await context.new_page()
    page.on("pageerror", lambda e: errors.append("JS: " + str(e)[:160]))
    page.on("console", lambda msg: errors.append("console: " + msg.text[:160])
            if msg.type == "error" else None)
    page.on("response", lambda res: errors.append(f"{res.status} {res.url[:160]}")
            if res.status >= 400 else None)
    try:
        response = await page.goto(base + target, wait_until="domcontentloaded", timeout=30000)
        row["status"] = response.status if response else None
        if row["status"] != 200 or page.url != base + target:
            errors.append(f"status or location: {row['status']} {page.url}")
        await page.wait_for_load_state("load", timeout=20000)
        data = await asyncio.wait_for(page.evaluate(SNAPSHOT), timeout=30)
        extra = await page.evaluate(EXTRA)
        row.update(lang=data["lang"], direction=extra["direction"], scrollWidth=data["width"],
                   height=data["height"], overflow=data["overflow"], clipped=data["clipped"],
                   images=data["images"], anchors=data["anchors"], cards=extra["cards"],
                   mainSHA256=hashlib.sha256(data["main"].encode()).hexdigest())
        if data["lang"] != lang or extra["direction"] != ("rtl" if lang == "ar" else "ltr"):
            errors.append("wrong language or direction")
        if not data["main"].strip() or "\ufffd" in data["main"]:
            errors.append("missing or corrupted text")
        if not extra["css"] or not all(extra["css"]):
            errors.append("missing stylesheet")
        if data["width"] > width or data["overflow"] or data["clipped"]:
            errors.append("horizontal overflow or clipped text")
        if data["broken"] or len(data["images"]) != count:
            errors.append(f"expected {count} images, broken: {data['broken'][:3]}")
        if extra["missingAlt"]:
            errors.append(f"missing image descriptions: {extra['missingAlt']}")
        if path.startswith("/works/"):
            expected = ["work-" + code.lower() for code in extra["works"]]
            if len(expected) * 2 != count or data["anchors"] != expected:
                errors.append("work IDs or ordered anchors differ from thumbnails")
    except Exception as exc:
        errors.append(str(exc)[:300])
    finally:
        await page.close()
    return row


def compare(rows, routes):
    references = {r["route"]: r for r in rows if r["language"] == "en"}
    for row in rows:
        ref = references[row["route"]]
        if "images" not in row:
            continue
        if row["route"] == INDEX:
            expected = {local(p, row["language"]) for p in routes if p.startswith("/works/")}
            if len(row["cards"]) != len(expected) or set(row["cards"]) != expected:
                row["errors"].append("series card destinations")
        if row is ref:
            continue
        for key in ("images", "anchors"):
            if row[key] != ref.get(key):
                row["errors"].append(f"{key} order differs from English")
        if row["mainSHA256"] == ref.get("mainSHA256"):
            row["errors"].append("main text identical to English")

    for lang in LANGUAGES:
        group = [r for r in rows if r["language"] == lang]
        counts = Counter(a for r in group for a in r.get("anchors", []))
        if len(counts) != 178 or any(v != 1 for v in counts.values()):
            next(r for r in group if r["route"] == INDEX)["errors"].append(
                f"{len(counts)} unique work anchors; expected each of 178 exactly once"
            )


async def run(args):
    routes = pages()
    start = datetime.now(timezone.utc).isoformat()
    semaphore = asyncio.Semaphore(args.jobs)
    base = args.url.rstrip("/")
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=shutil.which("chromium") or
                                          shutil.which("google-chrome"))
        context = await browser.new_context(
            viewport={"width": args.width, "height": 844 if args.width < 768 else 900},
            locale="ja-JP", reduced_motion="reduce",
        )

        async def inspect(path, lang):
            async with semaphore:
                return await inspect_page(context, base, path, lang, routes[path], args.width)

        rows = await asyncio.gather(*(inspect(p, l) for l in LANGUAGES for p in routes))
        version = browser.version
        await browser.close()
    compare(rows, routes)
    failures = [r for r in rows if r["errors"]]
    summary = dict(pages=len(rows), languages=len(LANGUAGES), routes=len(routes),
                   failures=len(failures), width=args.width)
    result = dict(url=base, chromium=version, started=start, summary=summary, pages=rows,
                  ended=datetime.now(timezone.utc).isoformat())
    args.out.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    for row in failures[:12]:
        print(row["path"], row["errors"][:2], row.get("overflow", [])[:1],
              row.get("clipped", [])[:1])
    print(summary)
    return int(bool(failures))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--width", type=int, required=True)
    parser.add_argument("--jobs", type=int, default=4, choices=range(1, 13))
    parser.add_argument("--out", type=Path, required=True)
    raise SystemExit(asyncio.run(run(parser.parse_args())))
