"""Audit sitemap, public links, direction and language before client hydration."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree
from public_languages import LANGUAGES, local, pages

root = Path(".next/server/app")
xml = ElementTree.parse(root / "sitemap.xml.body")
alternates = {urlsplit(row[0].text).path: {e.attrib["hreflang"]:urlsplit(e.attrib["href"]).path for e in row[1:]} for row in xml.getroot()}

class Parser(HTMLParser):
    def __init__(self,path,language):
        super().__init__()
        self.language = language
        self.path = path
        self.links = []
        self.html = False
        self.feed((root / (path.strip("/") or "index")).with_suffix(".html").read_text())
        assert self.html
    def handle_starttag(self,tag,attrs):
        d = dict(attrs)
        if tag == "html":
            assert d["lang"]==self.language and d.get("dir","ltr")==("rtl" if self.language=="ar" else "ltr"),self.path
            self.html=True
        if tag == "a":
            href=d["href"]
            if not href.startswith("/"): return
            route=urlsplit(href).path
            if "lang" in d and d.get("hreflang")==d["lang"]:
                assert alternates[self.path][d["lang"]]==route
                return
            if route.startswith("/gallery/"):
                assert Path("public"+route).is_file()
            else:
                assert route in alternates or route in ["/private-preview","/ja/private-preview"],(self.path,route)
                if self.language not in ["ja","en"] and not route.startswith("/"+self.language+"/") and route!="/"+self.language:
                    assert d.get("hreflang")=="en",(self.path,route)
            self.links.append(route)

total=0
for route in pages():
    targets={l:local(route,l) for l in LANGUAGES}
    for lang,path in targets.items():
        assert alternates[path]==targets,path
        total+=len(Parser(path,lang).links)
print("HTML and sitemap OK",len(pages())*len(LANGUAGES),"pages",total,"links")
