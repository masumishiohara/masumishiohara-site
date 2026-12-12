"""Single-slot, ephemeral test vault. No public paths or delivery adapter."""
import base64
import hashlib
import io
import json
import os
import re
import secrets
import sqlite3
import tempfile
from pathlib import Path
from time import time_ns

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SERIES = "black-ground-botanical-works"
SOURCE = {"slotId": "home-hero", "seriesSlug": SERIES,
          "assetPath": f"/gallery/{SERIES}/001.jpg", "page": "/"}
ORIGINAL = ROOT / "public" / SOURCE["assetPath"][1:]
PIXELS = 24000000
LIMIT = 6 * 1024 * 1024


def require(condition):
    if not condition:
        raise ValueError("rejected")


def ident():
    return secrets.token_hex(24)


def pack(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def seal(key, value, label):
    nonce = os.urandom(12)
    return nonce + key.encrypt(nonce, pack(value), label.encode())


def unseal(key, blob, label):
    return json.loads(key.decrypt(blob[:12], blob[12:], label.encode()))


def validate(data, meta):
    require(0 < len(data) <= LIMIT and data.startswith(b"\xff\xd8\xff") and data.endswith(b"\xff\xd9"))
    require(meta["mime"] == "image/jpeg" and meta["sha256"] == sha(data))
    require(meta["sourceTarget"] == SOURCE)
    require(type(meta["fitPercent"]) is int and 25 <= meta["fitPercent"] <= 200)
    for axis in ("offsetX", "offsetY"):
        require(type(meta[axis]) in (float, int) and -.5 <= meta[axis] <= .5)
    require(re.fullmatch("#[0-9a-fA-F]{6}", meta["paddingColor"]))
    with Image.open(io.BytesIO(data), formats=["JPEG"]) as photo:
        require(photo.format == "JPEG" and photo.width * photo.height <= PIXELS)
        photo.load()


def record(data, meta, parent):
    validate(data, meta)
    return {**meta, "revision": ident(), "parent": parent, "createdAt": time_ns(),
            "image": base64.b64encode(data).decode()}


def verify(item, revision):
    require(item["revision"] == revision)
    validate(base64.b64decode(item["image"], validate=True), item)
    return item


class Vault:
    def __init__(self, stack):
        self.folder, self.backups = [
            Path(stack.enter_context(tempfile.TemporaryDirectory(prefix="visual-test-", dir="/tmp")))
            for _ in range(2)]
        self.primary, self.secondary = [AESGCM(os.urandom(32)) for _ in range(2)]
        self.connect()
        stack.callback(self.close)
        self.db.executescript("""
            CREATE TABLE versions(id TEXT PRIMARY KEY, body BLOB NOT NULL);
            CREATE TABLE head(slot TEXT PRIMARY KEY, rev TEXT, epoch INTEGER, pending TEXT);
            CREATE TABLE requests(token TEXT PRIMARY KEY, action TEXT, result TEXT);
            CREATE TABLE journal(token TEXT PRIMARY KEY, previous TEXT, candidate TEXT,
                                 epoch INTEGER, digest TEXT, status TEXT);
        """)
        data = ORIGINAL.read_bytes()
        item = record(data, dict(mime="image/jpeg", sourceTarget=SOURCE, sha256=sha(data),
                                 fitPercent=100, offsetX=0, offsetY=0, paddingColor="#000000"), None)
        with self.db:
            self.insert(item)
            self.db.execute("INSERT INTO head VALUES ('home-hero',?,0,NULL)", (item["revision"],))

    def connect(self):
        self.db = sqlite3.connect(self.folder / "test.sqlite", check_same_thread=False)
        self.db.execute("PRAGMA synchronous=FULL")

    def close(self):
        self.db.close()

    def insert(self, item):
        rev = item["revision"]
        self.db.execute("INSERT INTO versions VALUES (?,?)", (rev, seal(self.primary, item, rev)))

    def read(self, rev):
        blob, = self.db.execute("SELECT body FROM versions WHERE id=?", (rev,)).fetchone()
        return verify(unseal(self.primary, blob, rev), rev)

    def head(self):
        rev, epoch, pending = self.db.execute("SELECT rev,epoch,pending FROM head").fetchone()
        return dict(revision=rev, epoch=epoch, pending=pending)

    def claim(self, token, action, result):
        require(re.fullmatch("[0-9a-f]{48}", token))
        self.db.execute("INSERT INTO requests VALUES (?,?,?)", (token, action, result))

    def upload(self, token, expected, data, meta, guard):
        require(set(meta) == {"mime", "sourceTarget", "sha256", "fitPercent", "offsetX", "offsetY", "paddingColor"})
        require(expected == self.head() and expected["pending"] is None)
        item = record(data, meta, expected)
        rev = item["revision"]
        with self.db:
            self.claim(token, "upload", rev)
            self.insert(item)
            require(self.read(rev) == item and expected == self.head())
            guard()
        return rev

    def backup(self, token, bundle):
        path = self.backups / token
        with path.open("xb") as stream:
            stream.write(seal(self.secondary, bundle, token))
            stream.flush()
            os.fsync(stream.fileno())
        directory = os.open(self.backups, os.O_DIRECTORY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)

    def load_backup(self, token, digest):
        bundle = unseal(self.secondary, (self.backups / token).read_bytes(), token)
        require(sha(pack(bundle)) == digest)
        return bundle

    def switch(self, token, expected, rev, guard):
        require(self.head() == expected and expected["pending"] is None)
        old, epoch = expected["revision"], expected["epoch"]
        candidate = self.read(rev)
        require(candidate["parent"] == expected)
        bundle = dict(before=self.read(old), after=candidate, head=expected)
        digest = sha(pack(bundle))
        with self.db:
            self.claim(token, "switch", rev)
            self.backup(token, bundle)
            require(self.load_backup(token, digest) == bundle)
            self.db.execute("INSERT INTO journal VALUES (?,?,?,?,?,'pending')",
                            (token, old, rev, epoch, digest))
            guard()
            require(self.db.execute("""UPDATE head SET rev=?,epoch=epoch+1,pending=?
                WHERE rev=? AND epoch=? AND pending IS NULL""", (rev, token, old, epoch)).rowcount == 1)

    def recover(self):
        """Trusted recovery worker. Only an unfinished test switch may be reverted."""
        token = self.head()["pending"]
        if token is None:
            return False
        require(re.fullmatch("[0-9a-f]{48}", token))
        old, new, epoch, digest = self.db.execute(
            "SELECT previous,candidate,epoch,digest FROM journal WHERE token=? AND status='pending'",
            (token,)).fetchone()
        bundle = self.load_backup(token, digest)
        require(bundle["head"] == dict(revision=old, epoch=epoch, pending=None))
        before = verify(bundle["before"], old)
        verify(bundle["after"], new)
        with self.db:
            require(self.db.execute("""UPDATE head SET rev=?,epoch=epoch+1,pending=NULL
                WHERE rev=? AND epoch=? AND pending=?""", (old, new, epoch + 1, token)).rowcount == 1)
            # Recover even if the primary copy was lost. Never change repository assets.
            self.db.execute("""INSERT INTO versions VALUES (?,?)
                ON CONFLICT(id) DO UPDATE SET body=excluded.body""", (old, seal(self.primary, before, old)))
            require(self.read(old) == before)
            self.db.execute("UPDATE journal SET status='restored' WHERE token=?", (token,))
        return True
