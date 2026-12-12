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

from key_provider import KeyRef, PURPOSES, TestKeyStore

ROOT = Path(__file__).resolve().parents[2]
SERIES = "black-ground-botanical-works"
SOURCE = {"slotId": "home-hero", "seriesSlug": SERIES,
          "assetPath": f"/gallery/{SERIES}/001.jpg", "page": "/"}
ORIGINAL = ROOT / "public" / SOURCE["assetPath"][1:]
PIXELS = 24000000
LIMIT = 10 * 1024 * 1024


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
    return nonce + key.encrypt(nonce, pack(value), label)


def unseal(key, blob, label):
    return json.loads(key.decrypt(blob[:12], blob[12:], label))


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


def locations(stack):
    return tuple(Path(stack.enter_context(tempfile.TemporaryDirectory(
        prefix="visual-test-", dir="/tmp"))) for _ in range(2))


class Vault:
    def __init__(self, stack, *, paths=None, provider=None, refs=None, create=False):
        # The original loopback harness always starts from fresh temporary directories.
        if paths is None:
            paths = locations(stack)
            provider = TestKeyStore(stack)
            refs = provider.refs
            create = True
        self.folder, self.backups = paths
        require(self.folder != self.backups)
        for path in paths:
            require(path.is_dir() and not path.is_symlink() and not path.stat().st_mode & 0o077)
        self.provider = provider
        self.path = self.folder / "test.sqlite"
        if create:
            require(not any(self.folder.iterdir()) and not any(self.backups.iterdir()))
            self.path.touch(mode=0o600, exist_ok=False)
        self.connect()
        stack.callback(self.close)
        if create:
            self.refs = dict(refs)
            self.initialize()
        else:
            self.refs = {row[0]: KeyRef(*row) for row in self.db.execute(
                "SELECT purpose,key_id,generation FROM key_refs")}
            require(self.refs == refs and set(self.refs) == set(PURPOSES))
            require(self.db.execute("PRAGMA quick_check").fetchall() == [("ok",)])
            self.read(self.head()["revision"])

    def encrypt(self, purpose, value, label):
        ref = self.refs[purpose]
        return seal(AESGCM(self.provider.fetch(ref)), value, ref.aad(label))

    def decrypt(self, purpose, blob, label):
        ref = self.refs[purpose]
        return unseal(AESGCM(self.provider.fetch(ref)), blob, ref.aad(label))

    def initialize(self):
        self.db.executescript("""
            CREATE TABLE key_refs(purpose TEXT PRIMARY KEY, key_id TEXT, generation INTEGER);
            CREATE TABLE versions(id TEXT PRIMARY KEY, body BLOB NOT NULL);
            CREATE TABLE head(slot TEXT PRIMARY KEY, rev TEXT, epoch INTEGER, pending TEXT, proof BLOB NOT NULL);
            CREATE TABLE requests(token TEXT PRIMARY KEY, action TEXT, result TEXT);
            CREATE TABLE journal(token TEXT PRIMARY KEY, previous TEXT, candidate TEXT,
                                 epoch INTEGER, digest TEXT, status TEXT);
        """)
        data = ORIGINAL.read_bytes()
        item = record(data, dict(mime="image/jpeg", sourceTarget=SOURCE, sha256=sha(data),
                                 fitPercent=100, offsetX=0, offsetY=0, paddingColor="#000000"), None)
        with self.db:
            for purpose in PURPOSES:
                ref = self.refs[purpose]
                require(ref.purpose == purpose)
                self.db.execute("INSERT INTO key_refs VALUES (?,?,?)", (purpose, ref.key_id, ref.generation))
            self.insert(item)
            proof = self.head_proof(item["revision"], 0, None)
            self.db.execute("INSERT INTO head VALUES ('home-hero',?,0,NULL,?)", (item["revision"], proof))

    def connect(self):
        require(self.path.is_file() and not self.path.is_symlink())
        self.db = sqlite3.connect(self.path.as_uri() + "?mode=rw", uri=True, check_same_thread=False)
        self.db.execute("PRAGMA synchronous=FULL")

    def close(self):
        self.db.close()

    def encode_version(self, item):
        return self.encrypt("primary", item, item["revision"])

    def insert(self, item):
        rev = item["revision"]
        self.db.execute("INSERT INTO versions VALUES (?,?)", (rev, self.encode_version(item)))

    def read(self, rev):
        blob, = self.db.execute("SELECT body FROM versions WHERE id=?", (rev,)).fetchone()
        return verify(self.decrypt("primary", blob, rev), rev)

    def head_proof(self, rev, epoch, token):
        return self.encrypt("primary", [rev, epoch, token], "head:home-hero")

    def head(self):
        (slot, rev, epoch, pending, proof), = self.db.execute("SELECT * FROM head")
        require(slot == SOURCE["slotId"])
        require(self.decrypt("primary", proof, "head:home-hero") == [rev, epoch, pending])
        return dict(revision=rev, epoch=epoch, pending=pending)

    def claim(self, token, action, result):
        require(re.fullmatch("[0-9a-f]{48}", token))
        self.db.execute("INSERT INTO requests VALUES (?,?,?)", (token, action, result))

    def upload(self, token, expected, data, meta, guard, *, evidence=None):
        require(set(meta) == {"mime", "sourceTarget", "sha256", "fitPercent", "offsetX", "offsetY", "paddingColor"})
        require(expected == self.head() and expected["pending"] is None)
        item = record(data, meta, expected)
        if evidence is not None:
            item["review"] = evidence
        rev = item["revision"]
        with self.db:
            self.claim(token, "upload", rev)
            guard()
            self.insert(item)
            require(self.read(rev) == item and expected == self.head())
            guard()
        return rev

    def backup(self, token, bundle):
        path = self.backups / token
        with path.open("xb") as stream:
            stream.write(self.encrypt("backup", bundle, token))
            stream.flush()
            os.fsync(stream.fileno())
        directory = os.open(self.backups, os.O_DIRECTORY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)

    def load_backup(self, token, digest):
        path = self.backups / token
        require(path.is_file() and not path.is_symlink())
        bundle = self.decrypt("backup", path.read_bytes(), token)
        require(sha(pack(bundle)) == digest)
        return bundle

    def switch(self, token, expected, rev, guard):
        require(self.head() == expected and expected["pending"] is None)
        old, epoch = expected["revision"], expected["epoch"]
        candidate = self.read(rev)
        require(candidate["parent"] == expected)
        bundle = dict(before=self.read(old), after=candidate, head=expected, operation=token)
        digest = sha(pack(bundle))
        with self.db:
            self.claim(token, "switch", rev)
            self.backup(token, bundle)
            require(self.load_backup(token, digest) == bundle)
            self.db.execute("INSERT INTO journal VALUES (?,?,?,?,?,'pending')",
                            (token, old, rev, epoch, digest))
            proof = self.head_proof(rev, epoch + 1, token)
            guard()
            require(self.db.execute("""UPDATE head SET rev=?,epoch=epoch+1,pending=?,proof=?
                WHERE rev=? AND epoch=? AND pending IS NULL""", (rev, token, proof, old, epoch)).rowcount == 1)

    def recover(self):
        """Trusted recovery worker. Only an unfinished test switch may be reverted."""
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            current = self.head()
            token = current["pending"]
            rows = self.db.execute("""SELECT token,previous,candidate,epoch,digest FROM journal
                WHERE status='pending'""").fetchall()
            if token is None:
                require(not rows)
                return False
            require(re.fullmatch("[0-9a-f]{48}", token))
            (operation, old, new, epoch, digest), = rows
            require(operation == token and current == dict(revision=new, epoch=epoch + 1, pending=token))
            require(self.db.execute("SELECT action,result FROM requests WHERE token=?", (token,)).fetchone()
                    == ("switch", new))
            bundle = self.load_backup(token, digest)
            require(bundle["operation"] == token)
            require(bundle["head"] == dict(revision=old, epoch=epoch, pending=None))
            before = verify(bundle["before"], old)
            require(verify(bundle["after"], new) == self.read(new))
            require(bundle["after"]["parent"] == bundle["head"])
            proof = self.head_proof(old, epoch + 2, None)
            require(self.db.execute("""UPDATE head SET rev=?,epoch=epoch+1,pending=NULL,proof=?
                WHERE rev=? AND epoch=? AND pending=?""", (old, proof, new, epoch + 1, token)).rowcount == 1)
            self.db.execute("""INSERT INTO versions VALUES (?,?)
                ON CONFLICT(id) DO UPDATE SET body=excluded.body""", (old, self.encode_version(before)))
            require(self.read(old) == before)
            require(self.db.execute("UPDATE journal SET status='restored' WHERE token=? AND status='pending'",
                                    (token,)).rowcount == 1)
        return True
