"""Run after starting the offline Next server. No real credentials."""
import io
import os
import time
import unittest
from contextlib import ExitStack
from dataclasses import replace
from functools import partial
from unittest.mock import patch

from pathlib import Path

from PIL import Image, ImageChops

import test_editor
from private_blob import BlobGate, BlobVault, FakeBlob
from test_restart import worker
from vault import ORIGINAL, SOURCE, LIMIT, ident, sha


class Storage(unittest.TestCase):
    def setUp(self):
        self.v = BlobVault(self.enterContext(ExitStack()))
        self.store = self.v.objects
        self.start = self.v.head()
        self.original, = self.v.folder.glob("obj-*")

    def upload(self, data):
        meta = dict(mime="image/jpeg", sourceTarget=SOURCE, sha256=sha(data),
                    fitPercent=190, offsetX=0, offsetY=0, paddingColor="#000000")
        return self.v.upload(ident(), self.start, data, meta, lambda: None)

    def test_configuration(self):
        for env in ({"VISUAL_LAB": ""}, {"VERCEL_ENV": "preview"}, {"NODE_ENV": "production"},
                    {"VERCEL": "1"}, {"BLOB_READ_WRITE_TOKEN": "forbidden"}):
            with patch.dict(os.environ, env), self.assertRaises(ValueError):
                BlobVault(self.enterContext(ExitStack()))
        lease = self.store.lease
        for change in (dict(expires=time.monotonic()), dict(project="public"), dict(store="other"),
                       dict(audience="other"), dict(scopes=set())):
            with self.assertRaises(ValueError):
                FakeBlob(self.v.folder, replace(lease, **change), access="private")
        with self.assertRaises(ValueError):
            FakeBlob(self.v.folder, lease, access="public")
        self.store.lease = replace(lease, scopes={"read"})
        with self.assertRaises(ValueError):
            self.store.create(b"test")

    def test_permissions(self):
        for path in ("../test.sqlite", "test.sqlite", "/tmp/file", "https://example.invalid"):
            with self.assertRaises(ValueError):
                self.store.read(path)
        key = self.store.create(b"test")
        with patch("private_blob.ident", return_value=key[4:]), self.assertRaises(FileExistsError):
            self.store.create(b"changed")
        with self.assertRaises(ValueError):
            self.store.delete(key, sha(b"test"))
        maintenance = FakeBlob(self.v.folder, replace(self.store.lease, scopes={"read", "delete"}),
                               access="private")
        with self.assertRaises(ValueError):
            maintenance.delete(key, sha(b"changed"))
        maintenance.delete(key, sha(b"test"))
        with self.assertRaises(FileNotFoundError):
            self.store.read(key)

    def test_large_jpeg(self):
        buf = io.BytesIO()
        Image.frombytes("RGB", (3000, 3000), os.urandom(27000000)).save(buf, "JPEG", quality=92)
        data = buf.getvalue()
        print("test JPEG bytes", len(data))
        self.assertGreater(len(data), 7.2 * 1024**2)
        rev = self.upload(data)
        self.assertEqual(self.v.read(rev)["sha256"], sha(data))
        for bad in (data + bytes(LIMIT - len(data)) + b"\xff\xd9", b"\xff\xd8\xffbad\xff\xd9"):
            with self.assertRaises((ValueError, OSError)):
                self.upload(bad)
        self.assertEqual(self.v.head(), self.start)

    def test_outage_and_corruption(self):
        with patch.object(self.store, "read", side_effect=ConnectionError), self.assertRaises(ConnectionError):
            self.upload(ORIGINAL.read_bytes())
        self.assertEqual(self.v.db.execute("select count(*) from versions").fetchone(), (1,))
        self.original.write_bytes(b"corrupt")
        with self.assertRaises(ValueError):
            self.v.read(self.start["revision"])
        self.assertEqual(self.v.head(), self.start)

    def test_restore_missing_original(self):
        rev = self.upload(ORIGINAL.with_name("009.jpg").read_bytes())
        self.v.switch(ident(), self.start, rev, lambda: None)
        pending = self.v.head()
        self.original.unlink()  # Only the disposable encrypted copy
        with patch.object(self.store, "create", side_effect=ConnectionError), self.assertRaises(ConnectionError):
            self.v.recover()
        self.assertEqual(self.v.head(), pending)
        self.assertTrue(self.v.recover())
        self.assertFalse(self.original.exists())
        self.assertEqual(self.v.read(self.start["revision"])["sha256"], sha(ORIGINAL.read_bytes()))


class BlobEditor(test_editor.EditorFlow):
    def start(self, action, offline=False, *, target=worker):
        options = dict(gate_type=BlobGate) if target is test_editor.editor_server else {}
        return super().start(action, offline, target=partial(target, factory=BlobVault, **options))

    def pixels(self, expected, actual):
        with Image.open(expected) as a, Image.open(actual) as b:
            self.assertEqual(a.size, b.size)
            self.assertIsNone(ImageChops.difference(a.convert("RGB"), b.convert("RGB")).getbbox())

    def capture_view(self, page, device, output):
        super().capture_view(page, device, output)
        width = 1280 if device == "PC" else 390
        name = f"compare-{width}.png"
        self.pixels(Path(__file__).parent / "evidence" / name, output / name)
        self.tiles(page, width, output, "before")

    def tiles(self, page, width, output, phase):
        # Capture every viewport to the end of the page, including the last partial screen.
        for side, frame in enumerate(page.locator("[data-board] iframe").all()):
            initial, height, total = frame.evaluate("""f => [f.contentWindow.scrollY,
                f.contentWindow.innerHeight, f.contentDocument.documentElement.scrollHeight]""")
            self.assertEqual(frame.evaluate("f => f.contentWindow.innerWidth"), width)
            for top in range(0, total, height):
                y = min(top, max(0, total - height))
                frame.evaluate(" (f, y) => f.contentWindow.scrollTo({top:y,behavior:'instant'})", y)
                self.assertEqual(frame.evaluate("f => f.contentWindow.scrollY"), y)
                name = f"{width}-{side}-{total}-{y}.png"
                dest = output / (phase + name)
                frame.screenshot(path=dest, animations="disabled")
                if phase == "after":
                    self.pixels(output / ("before" + name), dest)
            frame.evaluate("(f, y) => f.contentWindow.scrollTo(0,y)", initial)
            print(phase, width, side, total, flush=True)

    def after_restore(self, page, output):
        for device, width in [("PC", 1280), ("スマートフォン", 390)]:
            page.get_by_role("button", name=device, exact=True).click()
            page.locator("[data-board] iframe").first.wait_for(state="visible")
            page.wait_for_function("""width => {
                const frames = [...document.querySelectorAll('[data-board] iframe')];
                return frames.length === 2 && frames.every(f =>
                  f.contentWindow.innerWidth === width && f.contentDocument.querySelector('main')
                  && getComputedStyle(f).visibility === 'visible');
            }""", arg=width)
            self.tiles(page, width, output, "after")
        self.assertEqual(len(list(output.glob("before*"))), len(list(output.glob("after*"))))

    def confirm_owner(self, body):
        self.post("/upload", body, 403)
        self.assertEqual(self.command("confirm-test-owner"), self.before["head"])
        self.post("/upload", {**body, "pathname": "other"}, 403)
        self.post("/delete", {}, 403)
        self.post("/read", {}, 403)
        self.post("/token", {}, 403)

    def crash(self, process):
        super().crash(process)
        self.saved = {p: sha(p.read_bytes()) for p in self.paths[0].glob("obj-*")}
        self.assertEqual(len(self.saved), 2)
        for p in self.saved:
            self.assertNotIn(test_editor.PHOTO.read_bytes()[:256], p.read_bytes())

    def assert_restored(self, result):
        super().assert_restored(result)
        self.assertEqual(len(list(self.paths[0].glob("obj-*"))), 3)
        self.assertEqual(self.saved, {p: sha(p.read_bytes()) for p in self.saved})


if __name__ == "__main__":
    unittest.main(verbosity=2)
