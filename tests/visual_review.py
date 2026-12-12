"""Local Chromium smoke test. Uses a fresh context and the repository's own photographs."""
from hashlib import sha256
import json
import os
import re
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


def check_rehearsal(page, editor, text):
    panel = page.locator("#rehearsal")
    uploader = panel.get_by_label("確認票のJSON")
    register = panel.get_by_text("試作用の認証情報を登録", exact=True)
    start = panel.get_by_text("認証して復元テストを開始", exact=True)
    status = panel.get_by_role("status")
    session = page.context.new_cdp_session(page)
    session.send("WebAuthn.enable")
    auth = session.send("WebAuthn.addVirtualAuthenticator", {"options": {
        "protocol": "ctap2", "transport": "internal", "hasUserVerification": True,
        "isUserVerified": True, "hasResidentKey": True,
    }})

    def upload(content):
        uploader.set_input_files({"name": "review.json", "mimeType": "application/json",
                                  "buffer": content.encode()})

    upload(text.replace('"pc": true', '"pc": false'))
    expect(status).to_contain_text("一致しません")
    expect(register).to_be_disabled()
    upload(text.replace("009.jpg", "008.jpg"))
    expect(status).to_contain_text("一致しません")
    expect(register).to_be_disabled()
    upload(text)
    register.click()
    expect(start).to_be_enabled()
    session.send("WebAuthn.setResponseOverrideBits", {**auth, "isBogusSignature": True})
    start.click()
    expect(status).to_contain_text("端末認証に失敗")
    expect(panel.get_by_text("保管中の試験用コピー")).to_have_count(0)
    session.send("WebAuthn.setResponseOverrideBits", {**auth, "isBogusSignature": False})
    start.click()
    expect(status).to_contain_text("試験成功", timeout=12000)
    expect(start).to_be_disabled()

    # Simulate an interruption just after switching the local copy.
    edit = """async mode => {
      const read = req => new Promise((ok, fail) => {
        req.onsuccess = () => ok(req.result);
        req.onerror = () => fail(req.error);
      });
      const db = await read(indexedDB.open('visual-rehearsal'));
      const tx = db.transaction('local','readwrite');
      const store = tx.objectStore('local');
      const batch = await read(store.get('batch'));
      const copy = batch.copies[0];
      if (mode === 'swap') copy.current = copy.candidate;
      if (mode === 'damage') copy.backup = copy.candidate;
      if (mode !== 'check') store.put(batch,'batch');
      await new Promise((ok, fail) => { tx.oncomplete = ok; tx.onabort = fail; });
      db.close();
      const bytes = await crypto.subtle.digest('SHA-256', await copy.current.arrayBuffer());
      return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,'0')).join('');
    }"""
    original = sha256((GALLERY / "001.jpg").read_bytes()).hexdigest()
    assert page.evaluate(edit, "check") == original
    assert page.evaluate(edit, "swap") == sha256(PHOTO.read_bytes()).hexdigest()
    page.reload()
    restore = panel.get_by_text("試験用コピーを復元", exact=True)
    restore.click()
    expect(status).to_contain_text("元画像との一致")
    assert page.evaluate(edit, "check") == original
    page.evaluate(edit, "damage")
    restore.click()
    expect(status).to_contain_text("バックアップが一致しない")
    page.once("dialog", lambda dialog: dialog.accept())
    panel.get_by_text("試験用コピーを削除", exact=True).click()
    expect(status).to_contain_text("削除しました")
    page.reload()
    expect(panel.get_by_text("保管中の試験用コピー")).to_have_count(0)
    expect(page.locator("#review article")).to_contain_text(PHOTO.name)
    # A different tab edits the draft after JSON validation.
    upload(text)
    expect(start).to_be_enabled()
    editor.evaluate(FIXTURE, "changed")
    start.click()
    expect(status).to_contain_text("最終照合に失敗")
    expect(start).to_be_disabled()
    assert page.evaluate(edit, "check") == original
    editor.evaluate(FIXTURE, "original")
    session.detach()


def reviewed_fixture(context, capture=None):
    context.set_default_timeout(20000)
    # Simulate the unavailable public origin. Do not contact a live deployment.
    context.route("**/visual/compare/published?*", lambda route: route.fulfill(status=502))
    editor = context.new_page()
    editor.goto(URL)
    editor.locator("aside button[title]").first.wait_for()
    editor.frame_locator("iframe").locator('[data-editor-slot="home-hero"]').click()
    editor.locator('input[type=file]').set_input_files(PHOTO)
    size = editor.locator("#artwork-fit-size")
    color = editor.locator("#artwork-padding-color")
    size.fill("25")
    editor.get_by_role("button", name="現在の調整を下書き保存").click()
    editor.get_by_role("button", name="下書き保存済み").wait_for()
    size.fill("200")
    color.fill("#123456")
    overlay = editor.frame_locator("iframe").locator("[data-local-fit-preview]")
    overlay.drag_to(overlay, source_position={"x": 45, "y": 45}, target_position={"x": 65, "y": 60})
    editor.get_by_role("button", name="現在の調整を下書き保存").click()
    editor.get_by_role("button", name="下書き保存済み").wait_for()
    editor.reload()
    editor.locator("aside button[title]").first.wait_for()
    editor.frame_locator("iframe").locator('[data-editor-slot="home-hero"]').click()
    editor.get_by_role("button", name="保存した下書きを復元").click()
    expect(size).to_have_value("200")
    expect(color).to_have_value("#123456")
    expect(overlay.locator("img")).to_be_visible()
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
        if capture:
            capture(page, device)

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
    assert "HTML" in report["source"]["fallbackReason"]
    adjustments = change["adjustments"]
    assert adjustments["fitPercent"] == 200 and adjustments["paddingColor"] == "#123456"
    assert adjustments["offsetX"] > 0 and adjustments["offsetY"] > 0
    assert change["checks"]["pc"] and change["checks"]["smartphone"]

    return editor, page, text


def run(browser):
    context = browser.new_context(viewport={"width": 1400, "height": 960})
    requests = []
    context.on("request", lambda request: requests.append(request))
    editor, page, text = reviewed_fixture(context)
    sheet = page.locator("#review")
    download = sheet.get_by_role("button", name="確認票をダウンロード")
    check_rehearsal(page, editor, text)

    # Serve repository HTML and images locally under a simulated public origin.
    origin = "https://www.masumishiohara.com"
    local = URL.split("/ja/")[0]
    html = re.sub(r' data-editor-[a-z]+="[^"]*"', '', context.request.get(local).text())
    version = json.loads(text)["changes"][0]["original"]["sha256"]

    def published(route):
        if "original=" in route.request.url:
            route.fulfill(json={"sha256": version})
        else:
            route.fulfill(json={"origin": origin, "html": html})

    page.route(origin + "/**", lambda route: route.fulfill(
        response=context.request.get(route.request.url.replace(origin, local))))
    page.route("**/visual/compare/published?*", published)
    page.reload()
    expect(sheet).to_contain_text("比較元　公開ページ")
    sheet.get_by_role("checkbox").click()
    expect(sheet.get_by_role("checkbox")).to_be_checked()
    html += "<!-- changed -->"
    download.click()
    expect(sheet).to_contain_text("比較元が変更")
    expect(download).to_be_disabled()
    expect(sheet.get_by_role("checkbox")).not_to_be_checked()
    version = "0" * 64
    page.reload()
    expect(sheet).to_contain_text("元画像と異なります")
    expect(download).to_be_disabled()
    page.unroute("**/visual/compare/published?*")
    page.reload()
    expect(download).to_be_enabled()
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
