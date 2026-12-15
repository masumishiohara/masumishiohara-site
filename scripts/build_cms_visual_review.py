#!/usr/bin/env python3
"""Self-contained offline visual reviewer for the owner.

Only reads existing CI screenshot artifacts; does not fetch unpublished assets
or upload any images, modify the site, or require an external service.
The output can be opened locally in Chrome as a SINGLE index.html.
"""
import base64
import hashlib
import json
from pathlib import Path

ROOT = Path("artifacts")
PUBLIC = ROOT / "cms-live-baseline"
BRANCH = ROOT / "cms-local-baseline"
DEST = ROOT / "cms-review"
TEST = Path("test-results")

def manifest(where):
    return json.loads((where / "manifest.json").read_text(encoding="utf-8"))

prod = manifest(PUBLIC)
dev = manifest(BRANCH)
report = json.loads((ROOT / "cms-comparison" / "report.json").read_text())
if prod["totalCaptures"] != 50 or dev["totalCaptures"] != 50:
    raise RuntimeError("PCとスマホの50画面が揃っていません。")
if report["total"] != 50 or report["bad"] != 0:
    raise RuntimeError("表示差分の検査に失敗したため、確認画面を作成しません。")

sources = {}
images = {}
def embed(file):
    data = file.read_bytes()
    if not data:
        raise RuntimeError("空のスクリーンショットです: " + str(file))
    if file.suffix.lower() == ".png":
        if not data.startswith(b"\x89PNG\r\n\x1a\n"):
            raise RuntimeError("PNGの読み込みに失敗: " + str(file))
        mime = "image/png"
    elif file.suffix.lower() in (".jpg", ".jpeg"):
        if not data.startswith(b"\xff\xd8\xff"):
            raise RuntimeError("JPEGの読み込みに失敗: " + str(file))
        mime = "image/jpeg"
    else:
        raise RuntimeError("不明な形式の画像です: " + str(file))
    digest = hashlib.sha256(data).hexdigest()
    if digest not in sources:
        key = str(len(sources))
        sources[digest] = key
        images[key] = "data:" + mime + ";base64," + base64.b64encode(data).decode("ascii")
    return sources[digest]

dev_by_route = {(entry["route"], entry["variant"]): entry for entry in dev["evidence"]}
pages = {}
for entry in prod["evidence"]:
    route, variant = entry["route"], entry["variant"]
    if not route.startswith("/") or variant not in ("pc", "mobile"):
        raise RuntimeError("ページ識別情報が不正です。")
    other = dev_by_route.get((route, variant))
    if not other or other["fileName"] != entry["fileName"]:
        raise RuntimeError("実サイトと開発版のページ対応が不正です。")
    name = entry["fileName"]
    if "/" in name or ".." in name:
        raise RuntimeError("画像ファイル名が不正です。")
    pages.setdefault(route, {})[variant] = {
        "before": embed(PUBLIC / name), "after": embed(BRANCH / name),
    }

manager = {device: embed(TEST / ("free-cms-" + device + ".png"))
           for device in ("pc", "mobile")}
comparisons = {device: embed(TEST / ("cms-" + device + "-whole-page-comparison.png"))
               for device in ("pc", "mobile")}

data = json.dumps({
    "images": images, "pages": pages,
    "manager": manager, "comparisons": comparisons,
}, ensure_ascii=False, separators=(",", ":"))
data = data.replace("<", "\\u003c").replace(">", "\\u003e")
html = """<!doctype html><html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Masumi Shiohara | 作品管理室・ページ全体の比較</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f5f0;color:#193d30;font:14px/1.6 system-ui,"Yu Gothic",Meiryo,sans-serif}
header{position:sticky;top:0;z-index:4;background:#fff;border-bottom:1px solid #c6d5c9;padding:10px 16px;box-shadow:0 2px 9px #0001}
h1{font-size:19px;margin:0 0 4px}header p{font-size:12px;margin:0 0 9px;color:#516960}
nav{display:flex;flex-wrap:wrap;gap:8px}button,select{cursor:pointer;padding:9px 12px;background:#fff;border:1px solid #b8c9bd;color:#193d30;border-radius:7px;font:inherit}
button[aria-pressed="true"]{background:#20553e;color:white}select{min-width:min(420px,100%)}
.status{background:#dfeee4;padding:8px 16px}.tip{margin:12px;padding:13px;border-left:4px solid #226e4b;background:#fff}
.compare{display:flex;gap:13px;margin:12px;align-items:flex-start}.column{width:calc(50% - 7px);min-width:0}
h2{margin:0;text-align:center;padding:9px;background:#d6e6d9;font-size:15px}
.imagepane{background:#101312;overflow-x:auto}.imagepane img{max-width:none;display:block;width:100%;height:auto;margin:0 auto}
#managerArea{max-width:1440px;margin:12px auto 50px;padding:12px;background:#fff;overflow-x:auto}#managerArea img{width:100%;max-width:none;height:auto;display:block;margin:0 auto}
[hidden]{display:none!important}
@media(max-width:680px){header{position:relative}nav select{width:100%}.compare{display:block}.column{width:100%;margin-bottom:15px}}
</style></head><body>
<header><h1>Masumi Shiohara — 作品管理室・ページ全体の比較</h1>
<p>実際のブラウザで撮影。オフライン閲覧専用・本番サイトの変更なし・Sanity無料プラン</p>
<nav>
<button id="pagesButton" aria-pressed="true">① ページ全体を比較</button>
<button id="managerButton" aria-pressed="false">② 管理画面を見る</button>
<select id="route" aria-label="ページを選択"></select>
<button id="pc" aria-pressed="true">PC</button>
<button id="mobile" aria-pressed="false">スマホ</button>
<button id="plus">拡大＋</button><button id="minus">縮小－</button>
</nav></header>
<div class="status"><b>✅ 公開25ページ × PC・スマホ＝50画面</b> ／ <b>✅ 開発版との差分0件</b> ／ 未公開写真の送信なし</div>
<p id="tip" class="tip"></p>
<div id="comparison" class="compare"><div class="column"><h2>左：現在公開されているページ</h2>
<div class="imagepane"><img id="before" alt="公開サイトのページ全体"></div></div>
<div class="column"><h2>右：開発版（未公開）</h2>
<div class="imagepane"><img id="after" alt="開発版のページ全体"></div></div></div>
<div id="managerArea" hidden><p><b>管理画面のスクリーンショット</b> — 実際の編集操作には別途本人認証が必要です。</p>
<button id="regular" aria-pressed="true">通常の管理画面</button>
<button id="compareButton" aria-pressed="false">変更前後を比較した管理画面</button>
<img id="managerImage" alt="作品管理画面全体"></div>
<script>
const DATA=__EVIDENCE__;
const byId=id=>document.getElementById(id);
let mode="pages",device="pc",compare=false,zoom=1;
for(const name of Object.keys(DATA.pages)){
 const option=document.createElement("option");option.value=name;
 option.textContent=name==="/"?"トップ /":name==="/ja"?"日本語トップ /ja":name==="/projects/botanical-portraits"?"Works 作品一覧":name;
 byId("route").append(option);
}
function render(){
 byId("pagesButton").setAttribute("aria-pressed",mode==="pages");
 byId("managerButton").setAttribute("aria-pressed",mode==="manager");
 byId("pc").setAttribute("aria-pressed",device==="pc");
 byId("mobile").setAttribute("aria-pressed",device==="mobile");
 byId("regular").setAttribute("aria-pressed",!compare);
 byId("compareButton").setAttribute("aria-pressed",compare);
 byId("route").hidden=mode==="manager";byId("comparison").hidden=mode==="manager";
 byId("managerArea").hidden=mode==="pages";
 if(mode==="pages"){
  const pick=DATA.pages[byId("route").value]?.[device];if(!pick)return;
  byId("before").src=DATA.images[pick.before];byId("after").src=DATA.images[pick.after];
  // Mobile captures are 390px wide. Do not enlarge them to desktop columns:
  // upscaling the bitmap obscures text and falsely resembles a broken CMS.
  byId("before").style.width=byId("after").style.width=
   device==="mobile"?(390*zoom)+"px":(100*zoom)+"%";
  byId("tip").textContent="左右に、写真1点ではなくページ全体を表示しています。下にスクロールして最後まで閲覧できます。どの場所の写真が変更されるか確認してください。";
 }else{
  byId("managerImage").src=DATA.images[(compare?DATA.comparisons:DATA.manager)[device]];
  // Display mobile management screenshots at native CSS width by default.
  // The adjacent +/- controls deliberately scale only on owner request.
  byId("managerImage").style.width=
   device==="mobile"?(390*zoom)+"px":(100*zoom)+"%";
  byId("tip").textContent="実際の管理画面のPC・スマホ全体です。プレビュー画像の読み込みが完了してから撮影しました。ここで本番を変更することはできません。";
 }
}
byId("pagesButton").onclick=()=>{mode="pages";render()};
byId("managerButton").onclick=()=>{mode="manager";render()};
byId("pc").onclick=()=>{device="pc";render()};
byId("mobile").onclick=()=>{device="mobile";render()};
byId("regular").onclick=()=>{compare=false;render()};
byId("compareButton").onclick=()=>{compare=true;render()};
byId("plus").onclick=()=>{zoom=Math.min(2.5,zoom+.25);render()};
byId("minus").onclick=()=>{zoom=Math.max(.5,zoom-.25);render()};
byId("route").onchange=render;
render();
</script></body></html>""".replace("__EVIDENCE__", data)
DEST.mkdir(parents=True, exist_ok=True)
out = DEST / "index.html"
out.write_text(html, encoding="utf-8")
print("閲覧専用HTMLを作成:", out, "ページ:", len(pages),
      "管理画面:", len(manager) + len(comparisons), "bytes:", out.stat().st_size)
