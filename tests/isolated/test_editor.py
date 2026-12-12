"""Browser to isolated vault and back. No user profile or remote destinations."""
import base64
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from shutil import which

from playwright.sync_api import expect, sync_playwright

from editor_contract import EditorGate, PHOTO, Review, TARGET
from key_provider import WorkerKeys
from server import isolated
from test_restart import ServerCase, summary
from vault import SOURCE, Vault, require, sha

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from visual_review import URL, reviewed_fixture

EDITOR = URL.split("/ja/")[0]


def editor_server(paths, refs, keys, control, review, token, *, factory=Vault, gate_type=EditorGate):
    # The private supervisor channel is never exposed via HTTP.
    def create(stack):
        return factory(stack, paths=paths, provider=WorkerKeys(keys), refs=refs, create=True)

    with isolated("isolated-test", vault_factory=create,
                  gate_factory=lambda origin, v: gate_type(origin, v, review)) as server:
        gate = server.gate
        vault = gate.vault
        control.send((gate.origin, gate.csrf, gate.invitation, summary(vault)))
        while True:
            command = control.recv()
            if command == "confirm-test-owner":
                gate.confirm_fixture()
            elif command == "expire":
                gate.session = (gate.session[0], gate.now())
            elif command == "read-only":
                gate.roles.remove("edit")
            elif command == "editor":
                gate.roles.add("edit")
            elif command == "deny":
                gate.roles.remove("approve")
            elif command == "allow":
                gate.roles.add("approve")
            elif command == "audit":
                current = summary(vault)
                item = vault.read(current["head"]["revision"])
                digest, = vault.db.execute("SELECT digest FROM journal WHERE token=?", (token,)).fetchone()
                bundle = vault.load_backup(token, digest)
                require(bundle["after"] == item and bundle["operation"] == token)
                control.send((current, item["review"], bundle["before"]["sha256"]))
                continue
            else:
                raise ValueError("unknown test control")
            control.send(vault.head())


def read_fixture(editor):
    # Check the exact fixture hash inside the browser before exporting any test bytes.
    require(editor.url == URL)
    return editor.evaluate("""async expected => {
      const read = req => new Promise((ok, fail) => {
        req.onsuccess = () => ok(req.result);
        req.onerror = () => fail(req.error);
      });
      const db = await read(indexedDB.open('masumi-shiohara-local-image-drafts'));
      const all = await read(db.transaction('visual-drafts', 'readonly').objectStore('visual-drafts').getAll());
      db.close();
      const [d] = all;
      if (all.length !== 1 || d.name !== '009.jpg' || d.sourceTarget.slotId !== 'home-hero'
          || d.file.size !== expected.size) throw Error("unexpected fixture");
      const digest = await crypto.subtle.digest('SHA-256', await d.file.arrayBuffer());
      const hex = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,'0')).join('');
      if (hex !== expected.hash) throw Error("unexpected bytes");
      const {file, key, ...draft} = d;
      const url = await new Promise((ok, fail) => {
        const reader = new FileReader();
        reader.onload = () => ok(reader.result);
        reader.onerror = fail;
        reader.readAsDataURL(file);
      });
      return {draft: {...draft, mime:file.type}, image:url.split(',')[1]};
    }""", {"size": PHOTO.stat().st_size, "hash": sha(PHOTO.read_bytes())})


def capture(page, device, output):
    width = 1280 if device == "PC" else 390
    board = page.locator("[data-board]")
    frames = board.locator("iframe")
    require(frames.count() == 2)
    geometry = []
    for frame in frames.all():
        require(frame.evaluate("f => f.contentWindow.innerWidth") == width)
        geometry.append(frame.evaluate("""f => Array.from(f.contentDocument.querySelectorAll(
            'header, main, main section, main article, main img, footer'),
            el => el.getBoundingClientRect().toJSON())"""))
    require(geometry[0] and geometry[0] == geometry[1])
    board.screenshot(path=output / f"compare-{width}.png")


class EditorFlow(ServerCase):
    def capture_view(self, page, device, output):
        capture(page, device, output)

    def after_restore(self, page, output):
        pass

    def confirm_owner(self, body):
        pass

    def post(self, path, body, code=200):
        status, result = self.auth.evaluate("""async ([path, body, csrf]) => {
          const r = await fetch(path, {method:'POST', credentials:'same-origin',
            headers:{'Content-Type':'application/json', 'X-Lab-CSRF':csrf}, body:JSON.stringify(body)});
          return [r.status, await r.json()];
        }""", [path, body, self.csrf])
        self.assertEqual(status, code, path)
        return result

    def proof(self, action, **kwargs):
        opts = self.post("/begin", dict(action=action, **kwargs))
        credential = self.auth.evaluate("""async options => {
          const create = !!options.rp;
          const publicKey = create ? PublicKeyCredential.parseCreationOptionsFromJSON(options)
                                   : PublicKeyCredential.parseRequestOptionsFromJSON(options);
          return (await navigator.credentials[create ? "create" : "get"]({publicKey})).toJSON()
        }""", opts)
        return dict(credential=credential)

    def command(self, name):
        self.pipe.send(name)
        return self.receive(self.pipe)

    def test_editor_to_cold_restore(self):
        require(os.getenv("VISUAL_LAB") == "isolated-test" and not os.getenv("VERCEL")
                and os.getenv("NODE_ENV") != "production" and __debug__)
        pw = self.enterContext(sync_playwright())
        browser = pw.chromium.launch(executable_path=which("chromium"))
        self.addCleanup(browser.close)
        ui = browser.new_context(viewport={"width": 1400, "height": 960}, service_workers="block")
        output = Path(tempfile.mkdtemp(prefix="visual-comparison-", dir="/tmp"))
        ui.route("**/*", lambda r: r.continue_() if r.request.url.startswith(EDITOR + "/")
                 and r.request.method == "GET" else r.abort())
        editor, page, text = reviewed_fixture(ui, lambda page, device: self.capture_view(page, device, output))
        snapshot = page.locator("[data-board] iframe").first.get_attribute("srcdoc")
        review = Review.pin(EDITOR, snapshot, text)
        fixture = read_fixture(editor)
        draft = fixture["draft"]
        self.assertEqual(draft["sourceTarget"], TARGET)
        image = base64.b64decode(fixture["image"], validate=True)
        review.validate(text, draft, image)
        panel = page.locator("#rehearsal")
        panel.get_by_label("確認票のJSON").set_input_files(
            {"name": "review.json", "mimeType": "application/json", "buffer": text.encode()})
        expect(panel.get_by_role("status")).to_contain_text("確認票が一致しました")
        self.assertEqual(sha(image), sha(PHOTO.read_bytes()))
        print("比較画像", output, flush=True)

        process, self.pipe = self.start(review, target=editor_server)
        self.first_pid = process.pid
        origin, self.csrf, invite, self.before = self.receive(self.pipe)
        require(origin.startswith("http://localhost:") and origin != EDITOR)
        # Separate cookie jar. The editor never receives credentials or the upload route.
        auth_context = browser.new_context(service_workers="block")
        auth_context.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin + "/") else r.abort())
        self.auth = auth_context.new_page()
        self.auth.goto(origin)
        cdp = auth_context.new_cdp_session(self.auth)
        cdp.send("WebAuthn.enable")
        device = cdp.send("WebAuthn.addVirtualAuthenticator", {"options": {
            "protocol": "ctap2", "transport": "internal", "hasUserVerification": True,
            "isUserVerified": True, "hasResidentKey": True}})
        initial = self.before["head"]
        body = dict(**fixture, report=text, evidence=review.evidence(), expected=initial, token=os.urandom(24).hex())
        self.post("/upload", {}, 403)
        self.post("/finish", self.proof("register", invite=invite))
        cdp.send("WebAuthn.setResponseOverrideBits", {**device, "isBogusSignature": True})
        self.post("/finish", self.proof("login"), 403)
        cdp.send("WebAuthn.setResponseOverrideBits", {**device, "isBogusSignature": False})
        self.post("/finish", self.proof("login"))
        self.assertEqual(self.auth.evaluate("document.cookie"), "")
        self.assertFalse(ui.cookies(origin))
        self.confirm_owner(body)
        self.assertEqual(self.command("read-only"), initial)
        self.post("/upload", {}, 403)
        self.assertEqual(self.command("editor"), initial)
        for changed in [
            dict(report=text + " "),
            dict(draft={**draft, "offsetX": -.25}),
            dict(draft={**draft, "sourceTarget": {**TARGET, "slotId": "other"}}),
            dict(expected={**initial, "epoch": 99}),
            *[dict(evidence={**body["evidence"], field: "0"*64}) for field in body["evidence"]],
        ]:
            self.post("/upload", {**body, **changed}, 403)

        stored = self.post("/upload", body)
        self.assertEqual(stored["evidence"], review.evidence())
        self.post("/upload", body, 403)
        args = dict(token=self.token, revision=stored["revision"], expected=initial)
        proof = self.proof("switch", args=args)
        self.assertEqual(self.command("deny"), initial)
        self.post("/finish", proof, 403)
        self.post("/begin", dict(action="switch", args=args), 403)
        self.assertEqual(self.command("allow"), initial)
        proof = self.proof("switch", args=args)
        self.assertEqual(self.command("expire"), initial)
        self.post("/finish", proof, 403)
        self.post("/finish", self.proof("login"))
        self.post("/begin", dict(action="switch", args={**args, "expected": {**initial, "epoch": 4}}), 403)
        self.assertFalse(self.backup.exists())
        proof = self.proof("switch", args=args)
        self.assertTrue(read_fixture(editor) == fixture)
        self.assertEqual(page.locator("[data-board] iframe").first.get_attribute("srcdoc"), snapshot)
        current = self.post("/finish", proof)
        self.post("/finish", proof, 403)
        self.post("/begin", dict(action="switch", args=args), 403)
        self.assertEqual(current, dict(epoch=1, revision=stored["revision"], pending=self.token))
        after, evidence, old_hash = self.command("audit")
        self.assertEqual(after["head"], current)
        self.assertEqual(evidence, review.evidence())
        self.assertEqual(old_hash, self.original)
        self.assertEqual(after["sha256"], review.candidate_hash)
        self.assertEqual(after["placement"], {"sourceTarget": SOURCE, **json.loads(text)["changes"][0]["adjustments"]})
        self.assertNotIn(image[:256], self.db.read_bytes())
        self.assertNotIn(image[:256], self.backup.read_bytes())
        self.crash(process)
        self.assert_restored(self.finish(self.start("recover")))
        self.denied()
        self.after_restore(page, output)
        # The browser draft, including its saved timestamp, must still match the reviewed file.
        self.assertTrue(read_fixture(editor) == fixture)
        print("認証・暗号化保管・版切替・強制停止・元版復旧を確認", flush=True)


if __name__ == "__main__":
    unittest.main(verbosity=2)
