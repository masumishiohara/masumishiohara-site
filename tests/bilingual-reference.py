"""Compare original English production build and local bilingual build (read-only)."""
import json
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import urlopen

class Page(HTMLParser):
    def __init__(self, url):
        super().__init__()
        self.photos, self.anchors, self.schema = [], [], []
        self.script = False
        with urlopen(url, timeout=20) as f:
            self.feed(f.read().decode())
    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if tag == "img":
            self.photos.append(d.get("src"))
        if d.get("id", "").startswith("work-"):
            self.anchors.append(d["id"])
        self.script = tag == "script" and d.get("type") == "application/ld+json"
    def handle_data(self, content):
        if self.script:
            self.schema.append(json.loads(content)["@type"])
    def handle_endtag(self, tag):
        if tag == "script":
            self.script = False

old, new = sys.argv[1:]
routes = json.loads((Path(__file__).parents[1]/"app/i18n/routes.json").read_text())
ids = []
for route in routes:
    ja = "/ja" if route == "/" else "/ja" + route
    base, en, jp = Page(old+route), Page(new+route), Page(new+ja)
    assert base.photos == en.photos == jp.photos, route
    assert base.schema == en.schema == jp.schema, route
    assert en.anchors == jp.anchors, route
    if route.startswith("/works/"):
        assert len(en.anchors)*2 == len(en.photos), route
        ids.extend(en.anchors)
assert len(ids) == len(set(ids)) == 178
print(len(routes), "routes matched. Unique works:", len(ids))
