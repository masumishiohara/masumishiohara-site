"""Create/check the public catalog fingerprint without changing any photos."""

import json
import re
import sys
from hashlib import sha256
from pathlib import Path
from PIL import Image, ImageOps

root = Path(__file__).resolve().parents[1]
source = (root / "app/work-series-data.ts").read_text()
out = root / "app/ja/kanri-demo/visual/batch/inventory.json"
series = re.findall(
    r'works: makeWorks\(\s*"([^"]+)",\s*"([^"]+)",\s*"[^"]+",\s*(\d+)', source
)
assets = {}
for slug, code, count in series:
    for index in range(1, int(count) + 1):
        url = f"/gallery/{slug}/{index:03}.jpg"
        path = root / "public" / url[1:]
        with Image.open(path) as image:
            w, h = ImageOps.exif_transpose(image).size
        assets[url] = dict(
            hash=sha256(path.read_bytes()).hexdigest(), width=w, height=h
        )
assert len(series) >= 12 and len(assets) >= 178
assert len({v["hash"] for v in assets.values()}) == len(assets)
data = json.dumps(assets, indent=2) + "\n"
if "--write" in sys.argv:
    out.write_text(data)
else:
    assert data == out.read_text(), "Unexpected gallery changes"
print(f"{len(series)} series, {len(assets)} distinct originals verified")
