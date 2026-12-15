"""Verify a .msgallery and prepare a new offline review directory. Never contacts Sanity."""

import argparse
import json
import re
import subprocess
import tempfile
from hashlib import sha256
from pathlib import Path

root = Path(__file__).resolve().parents[1]
inventory = json.loads(
    (root / "app/ja/kanri-demo/visual/batch/inventory.json").read_text()
)


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def prepare(src, dest):
    require(not dest.exists(), "Choose a new directory")
    with tempfile.TemporaryDirectory(dir=dest.parent) as temp, src.open("rb") as stream:
        folder = Path(temp)
        head = stream.read(64)
        line = stream.readline(32 * 1024 * 1024)
        require(
            line.endswith(b"\n") and sha256(line[:-1]).hexdigest().encode() == head,
            "Damaged manifest",
        )
        manifest = json.loads(line)
        rev = subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=root, text=True
        ).strip()
        require(
            manifest["format"] == 1 and manifest["commit"] == rev,
            "Use the source revision of this export",
        )
        data = manifest["catalog"]
        paths = {}
        (folder / "assets").mkdir()
        for a in manifest["assets"]:
            key, h = a["key"], a["sha256"]
            require(
                key not in paths and re.fullmatch("[a-f0-9]{64}", h),
                "Duplicate or invalid asset",
            )
            if key in inventory:
                require(
                    not a["size"] and inventory[key]["hash"] == h, "Original changed"
                )
                body = (root / "public" / key[1:]).read_bytes()
                paths[key] = key
            else:
                require(
                    key == "local:" + h and 0 < a["size"] <= 32 * 1024 * 1024,
                    "Invalid new asset",
                )
                body = stream.read(a["size"])
                ext = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}[
                    a["type"]
                ]
                paths[key] = f"/assets/{h}.{ext}"
                (folder / paths[key][1:]).write_bytes(body)
            require(sha256(body).hexdigest() == h, "Damaged photo")
        require(not stream.read(1), "Unexpected trailing data")
        rows = []
        seen = set()
        refs = set()
        series_ids = set()
        for order, p in enumerate(data["projects"]):
            code = p["code"]
            require(
                code not in series_ids and re.fullmatch("[A-Z][A-Z0-9-]+", code),
                "Invalid series",
            )
            series_ids.add(code)
            visible = [w for w in p["works"] if not w.get("hidden")]
            require(visible, "Empty series")
            cover = next((w for w in visible if w["id"] == code + "-001"), visible[0])
            p["heroImage"] = paths[cover["image"]]
            rows.append(
                dict(
                    _type="series",
                    seriesId=code,
                    titleEn=p["title"],
                    titleJa=p["jp"],
                    descriptionEn=p["statement"],
                    descriptionJa=p.get("descriptionJa", ""),
                    sortOrder=order,
                    published=False,
                    coverPath=p["heroImage"],
                )
            )
            for i, w in enumerate(p["works"]):
                key = w["image"]
                wid = w["id"]
                require(
                    wid and wid == w["captionFor"] and wid not in seen,
                    "Conflicting caption or ID",
                )
                seen.add(wid)
                refs.add(key)
                w["image"] = paths[key]
                rows.append(
                    dict(
                        _type="work",
                        workId=wid,
                        titleEn=w["title"],
                        titleJa=w.get("titleJa", ""),
                        commentEn=w["statement"],
                        commentJa=w.get("commentJa", ""),
                        seriesId=code,
                        sortOrder=i,
                        published=False,
                        imagePath=w["image"],
                    )
                )
        expected = {
            f"{code}-{i:03d}"
            for code, count in re.findall(
                r'works: makeWorks\(\s*"[^"]+",\s*"([^"]+)",\s*"[^"]+",\s*(\d+)',
                (root / "app/work-series-data.ts").read_text(),
            )
            for i in range(1, int(count) + 1)
        }
        require(
            len(expected) == len(inventory)
            and expected <= seen
            and refs == paths.keys(),
            "Missing work or orphaned asset",
        )
        (folder / "catalog.json").write_text(
            json.dumps(data, ensure_ascii=False, indent=2)
        )
        # Mapping for review only. Existing document IDs and asset references need owner reconciliation.
        (folder / "sanity-mapping.json").write_text(
            json.dumps(rows, ensure_ascii=False, indent=2)
        )
        require(not dest.exists(), "Output already exists")
        folder.rename(dest)
        print(
            f"{len(series_ids)} series, {len(seen)} works verified. Offline files only."
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    prepare(args.bundle, args.output)
