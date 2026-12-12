"""Local Chromium smoke test. Uses a fresh context and the repository's own photographs."""
from hashlib import sha256
import json
import os
from pathlib import Path
from shutil import which

from playwright.sync_api import expect, sync_playwright

URL = f"http://localhost:{int(os.environ.get('PORT', '3000'))}/ja/kanri-demo/visual"
GALLERY = Path(__file__).resolve().parents[1] / 'public/gallery/black-ground-botanical-works'
PHOTO = GALLERY / '009.jpg'

# Modify only the isolated test database. Retain the original fixture for each case.
FIXTURE = """async mode => {
  const read = req => new Promise((ok, fail) => {
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
  const db = await read(indexedDB.open('masumi-shiohara-local-image-drafts', 1));
  const tx = db.transaction('visual-drafts', 'readwrite');
  const store = tx.objectStore('visual-drafts');
  if (!window.fixture) [window.fixture] = await read(store.getAll());
  const draft = structuredClone(window.fixture);
  if (mode === 'missing') delete draft.file;
  if (mode === 'decode') draft.file = new Blob(['invalid'], {type:'image/jpeg'});
  if (mode === 'legacy') delete draft.sourceTarget;
  if (mode === 'conflict') draft.sourceTarget.slotId = 'home-material-canvas';
  if (mode === 'changed') draft.fitPercent = 145;
  store.clear();
  if (mode !== 'empty') store.put(draft);
  if (mode === 'duplicate') store.put({...draft, key: draft.key + '-copy'});
  await new Promise((ok, fail) => { tx.oncomplete = ok; tx.onabort = fail; });
  db.close();
}"""


def run(browser):
    context = browser.new_context(viewport={"width": 1400, "height": 960})
    context.set_default_timeout(20000)
    # Simulate the unavailable public origin. Do not contact a live deployment.
    context.route("**/visual/compare/published?*", lambda route: route.fulfill(status=502))
    requests = []
    context.on("request", lambda request: requests.append(request))
    editor = context.new_page()
    editor.goto(URL)
    editor.locator("aside button[title]").first.wait_for()
    editor.frame_locator("iframe").locator('[data-editor-slot="home-hero"]').click()
    editor.locator('input[type=file]').set_input_files(PHOTO)
    editor.locator("#artwork-fit-size").fill("190")
    editor.get_by_role("button", name="現在の調整を下書き保存").click()
    editor.get_by_role("button", name="下書き保存済み").wait_for()
    with editor.expect_popup() as opened:
        editor.locator("aside a[href*='compare']").click()
    page = opened.value
    sheet = page.locator("#review")
    download = sheet.get_by_role("button", name="確認票をダウンロード")
    expect(sheet).to_contain_text("本番確認未完了")
    for device in ["PC", "スマートフォン"]:
        page.get_by_role("button", name=device, exact=True).click()
        check = sheet.get_by_role("checkbox", name=device + "表示で画像と周囲の配置を確認した")
        check.click()
        expect(check).to_be_checked()

    with page.expect_download() as event:
        download.click()
    text = event.value.path().read_text(encoding="utf-8")
    assert "blob:" not in text and "data:" not in text and len(text) < 4000
    report = json.loads(text)
    assert report["dryRun"] and not report["publicationApproved"]
    assert report["source"]["type"] == "preview" and report["status"] == "本番確認未完了"
    change, = report["changes"]
    assert change["slotId"] == "home-hero"
    assert change["candidate"] == {
        "fileName": PHOTO.name, "sizeBytes": PHOTO.stat().st_size,
        "sha256": sha256(PHOTO.read_bytes()).hexdigest(),
    }
    assert change["original"]["sha256"] == sha256((GALLERY / "001.jpg").read_bytes()).hexdigest()
    assert change["adjustments"]["fitPercent"] == 190
    assert change["checks"]["pc"] and change["checks"]["smartphone"]

    editor.evaluate(FIXTURE, "changed")
    download.click()
    expect(page.get_by_text("以前の確認結果は無効", exact=False)).to_be_visible()
    expect(download).to_be_disabled()
    for mode, message in [
        ("duplicate", "重複"), ("legacy", "未登録"), ("conflict", "照合に失敗"),
        ("missing", "写真ファイルがない"), ("decode", "デコードできません"),
        ("empty", "検証未完了"),
    ]:
        editor.evaluate(FIXTURE, mode)
        page.reload()
        expect(sheet).to_contain_text(message)
        expect(download).to_be_disabled()
        expect(page.frame_locator("iframe").last.locator("[data-comparison-slot]")).to_have_count(0)

    page.add_init_script("Object.defineProperty(window, 'indexedDB', {value: undefined})")
    page.reload()
    expect(page.locator("main [role=alert]")).to_contain_text("保存領域を読み取れません")
    assert not [r.url for r in requests if r.method not in ("GET", "HEAD")]
    context.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(executable_path=which("chromium"))
        run(chromium)
        chromium.close()
        print("Visual review checks passed")
