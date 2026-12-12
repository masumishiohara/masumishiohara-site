import base64
import json
import os
import unittest
from contextlib import closing
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from shutil import which
from unittest.mock import patch

from cryptography.exceptions import InvalidTag
from playwright.sync_api import sync_playwright

from server import isolated
from vault import ORIGINAL, SOURCE, ident, pack, sha

PHOTO = ORIGINAL.with_name("009.jpg").read_bytes()
META = dict(sourceTarget=SOURCE, sha256=sha(PHOTO), mime="image/jpeg", fitPercent=190,
            offsetX=.1, offsetY=-.05, paddingColor="#000000")
MODE = "isolated-test"


class Safety(unittest.TestCase):
    def test_off_by_default(self):
        for mode in (None, "production", "preview"):
            with self.assertRaises(ValueError), isolated(mode):
                self.fail()
        for env in ({"VERCEL": "1"}, {"NODE_ENV": "production"}):
            with patch.dict(os.environ, env), self.assertRaises(ValueError), isolated(MODE):
                self.fail()

    def test_loopback_and_cleanup(self):
        with isolated(MODE) as server:
            self.assertEqual(server.server_address[0], "127.0.0.1")
            vault = server.gate.vault
            self.assertNotEqual(vault.folder, vault.backups)
            for folder in (vault.folder, vault.backups):
                self.assertEqual(folder.stat().st_mode & 0o777, 0o700)
        self.assertFalse(vault.folder.exists() or vault.backups.exists())


class Lab(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(executable_path=which("chromium"))

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.server = self.enterContext(isolated(MODE))
        self.g = self.server.gate
        self.v = self.g.vault
        self.initial = self.v.head()
        self.old = self.v.read(self.initial["revision"])
        self.page = self.browser.new_page()
        self.addCleanup(self.page.close)
        self.page.goto(self.g.origin)
        self.cdp = self.page.context.new_cdp_session(self.page)
        self.cdp.send("WebAuthn.enable")
        self.auth = self.cdp.send("WebAuthn.addVirtualAuthenticator", {"options": {
            "protocol": "ctap2", "transport": "internal", "hasUserVerification": True,
            "isUserVerified": True, "hasResidentKey": True}})
        self.cookie = ""

    def post(self, path, body, status=200, disconnect=False, **headers):
        conn = HTTPConnection("localhost", self.server.server_port, timeout=10)
        fields = {"Origin": self.g.origin, "X-Lab-CSRF": self.g.csrf, "Cookie": self.cookie,
                  "Content-Type": "application/json", **headers}
        with closing(conn):
            payload = pack(body)
            fields["Content-Length"] = str(len(payload))
            conn.request("POST", "/" + path, headers=fields)
            try:
                conn.send(payload)
            except BrokenPipeError:
                # The gate can reject headers before the entire image is sent.
                if status != 403:
                    raise
            if disconnect:
                return
            response = conn.getresponse()
            result = json.loads(response.read())
        if status is None:
            return response.status, result
        self.assertEqual(response.status, status, path)
        if response.getheader("Set-Cookie"):
            header = response.getheader("Set-Cookie")
            self.assertIn("HttpOnly; Secure; SameSite=Strict", header)
            self.cookie = header.split(";")[0]
        return result

    def sign(self, action, **extra):
        options = self.post("begin", dict(action=action, **extra))
        credential = self.page.evaluate("""async opts => {
          const create = !!opts.rp;
          const publicKey = create ? PublicKeyCredential.parseCreationOptionsFromJSON(opts)
                                   : PublicKeyCredential.parseRequestOptionsFromJSON(opts);
          const result = await navigator.credentials[create ? "create" : "get"]({publicKey});
          return result.toJSON();
        }""", options)
        return {"credential": credential}

    def enroll(self):
        invite = self.g.invitation
        self.post("finish", self.sign("register", invite=invite))
        self.post("begin", dict(action="register", invite=invite), 403)

    def login(self):
        self.enroll()
        self.post("finish", self.sign("login"))

    def payload(self, image=PHOTO, **overrides):
        return dict(token=ident(), expected=self.initial, image=base64.b64encode(image).decode(),
                    meta={**META, "sha256": sha(image), **overrides})

    def stage(self):
        self.login()
        body = self.payload()
        rev = self.post("upload", body)["revision"]
        self.post("upload", body, 403)
        return dict(token=ident(), expected=self.initial, revision=rev)

    def test_registration_and_session(self):
        self.post("begin", dict(action="register", invite="wrong"), 403)
        self.post("upload", self.payload(), 403)
        self.enroll()
        self.post("upload", self.payload(), 403)
        proof = self.sign("login")
        self.post("finish", proof)
        self.post("finish", proof, 403)
        self.post("upload", self.payload(), 403, **{"X-Lab-CSRF": "wrong"})
        self.post("upload", self.payload(), 403, Origin="https://example.invalid")
        self.post("upload", self.payload(), 403, Host="example.invalid")
        self.g.roles.remove("edit")
        self.post("upload", self.payload(), 403)
        self.g.roles.add("edit")
        self.g.now = lambda: self.g.session[1]
        self.post("upload", self.payload(), 403)
        self.assertEqual(self.v.head(), self.initial)

    def test_bogus_proofs_and_revocation(self):
        self.enroll()
        for flag in ("isBogusSignature", "isBadUV"):
            self.cdp.send("WebAuthn.setResponseOverrideBits", {**self.auth, flag: True})
            self.post("finish", self.sign("login"), 403)
            self.cdp.send("WebAuthn.setResponseOverrideBits", {**self.auth, flag: False})
        proof = self.sign("login")
        proof["credential"]["id"] = proof["credential"]["rawId"] = "AAAA"
        self.post("finish", proof, 403)
        proof = self.sign("login")
        with patch("server.RP", "invalid.localhost"):
            self.post("finish", proof, 403)
        proof = self.sign("login")
        self.g.counter = 2**32 - 1
        self.post("finish", proof, 403)
        self.g.counter = 0
        proof = self.sign("login")
        self.g.revoke()
        self.post("finish", proof, 403)
        self.post("begin", dict(action="login"), 403)

    def test_expired_and_wrong_origin(self):
        self.enroll()
        proof = self.sign("login")
        deadline = self.g.pending[3]
        with patch.object(self.g, "now", return_value=deadline):
            self.post("finish", proof, 403)
        proof = self.sign("login")
        with patch.object(self.g, "origin", "http://localhost:1"):
            self.post("finish", proof, 403, Host="localhost:1")
        self.assertIsNone(self.g.session)

    def test_rate_limit(self):
        for _ in range(50):
            self.post("begin", {}, 403)
        self.post("begin", dict(action="register", invite=self.g.invitation), 403)
        self.assertEqual(len(self.g.audit), 51)
        self.assertIsNotNone(self.g.invitation)

    def test_reject_bad_image_and_metadata(self):
        self.login()
        cases = [self.payload(b""), self.payload(b"\xff\xd8\xffbroken\xff\xd9"),
                 self.payload(PHOTO[10:]), self.payload(mime="image/png"),
                 self.payload(sha256="0" * 64), self.payload(fitPercent=201),
                 self.payload(offsetX=.6), self.payload(paddingColor="bad"),
                 self.payload(sourceTarget={**SOURCE, "slotId": "other"}),
                 self.payload(filename="../untrusted.jpg")]
        for body in cases:
            self.post("upload", body, 403)
        with patch("vault.PIXELS", 100):
            self.post("upload", self.payload(), 403)
        with patch("vault.LIMIT", len(PHOTO)-1):
            self.post("upload", self.payload(), 403)
        self.assertEqual(self.v.db.execute("SELECT COUNT(*) FROM versions").fetchone()[0], 1)

    def test_recovery_after_disconnect_and_database_reopen(self):
        args = self.stage()
        proof = self.sign("switch", args=args)
        # Close without waiting for the reply. The single-threaded server orders the retry.
        self.post("finish", proof, disconnect=True)
        self.post("finish", proof, 403)
        self.assertEqual(self.v.head()["revision"], args["revision"])
        self.assertEqual(self.v.read(args["revision"])["sha256"], sha(PHOTO))
        self.assertNotIn(PHOTO[:256], (self.v.backups / args["token"]).read_bytes())
        self.v.close()
        self.v.connect()
        with self.v.db:
            self.v.db.execute("UPDATE versions SET body=? WHERE id=?", (b"damaged", self.old["revision"]))
        self.assertTrue(self.v.recover())
        self.assertFalse(self.v.recover())
        self.assertEqual(self.v.read(self.v.head()["revision"]), self.old)
        self.assertEqual(self.old["sha256"], sha(ORIGINAL.read_bytes()))
        self.assertEqual(self.v.head()["epoch"], 2)
        self.post("begin", dict(action="switch", args=args), 403)
        self.post("upload", self.payload(), 403)

    def test_concurrent_upload_and_compare_and_swap(self):
        self.login()
        body = self.payload()
        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(lambda _: self.post("upload", body, None), range(2)))
        self.assertEqual(sorted(code for code, _ in results), [200, 403])
        args = dict(token=ident(), expected=self.initial, **dict(results)[200])
        proof = self.sign("switch", args=args)
        with self.v.db:
            self.v.db.execute("UPDATE head SET epoch=epoch+1,proof=?",
                              (self.v.head_proof(self.old["revision"], 1, None),))
        self.post("finish", proof, 403)
        self.assertEqual(self.v.head()["revision"], self.old["revision"])

    def test_backup_failure_timeout_and_role_loss(self):
        args = self.stage()
        proof = self.sign("switch", args=args)
        self.g.roles.remove("approve")
        self.post("finish", proof, 403)
        self.g.roles.add("approve")
        for failure in (InvalidTag(), TimeoutError(), OSError()):
            args["token"] = ident()
            proof = self.sign("switch", args=args)
            with patch.object(self.v, "load_backup", side_effect=failure):
                self.post("finish", proof, 403)
            self.assertEqual(self.v.head(), self.initial)
        self.assertEqual(self.v.db.execute("SELECT COUNT(*) FROM journal").fetchone()[0], 0)

    def test_timeout_during_backup(self):
        args = self.stage()
        proof = self.sign("switch", args=args)
        deadline = self.g.pending[3]
        load = self.v.load_backup

        def slow_read(*params):
            result = load(*params)
            self.g.now = lambda: deadline
            return result

        with patch.object(self.v, "load_backup", side_effect=slow_read):
            self.post("finish", proof, 403)
        self.assertEqual(self.v.head(), self.initial)

    def test_corrupt_backup_and_conflicting_restore(self):
        args = self.stage()
        self.post("finish", self.sign("switch", args=args))
        path = self.v.backups / args["token"]
        saved = path.read_bytes()
        path.write_bytes(saved[:-1])
        with self.assertRaises(InvalidTag):
            self.v.recover()
        path.write_bytes(saved)
        with self.v.db:
            self.v.db.execute("UPDATE head SET epoch=epoch+1")
        with self.assertRaises(ValueError):
            self.v.recover()
        with self.assertRaises(ValueError):
            self.v.head()
        self.assertEqual(self.v.db.execute("SELECT rev FROM head").fetchone(), (args["revision"],))


if __name__ == "__main__":
    unittest.main(verbosity=2)
