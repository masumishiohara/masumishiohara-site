"""Offline-only storage contract. No network transport, credentials or public URLs."""
import os
import re
import time
from dataclasses import dataclass
from typing import Protocol

from editor_contract import EditorGate
from vault import Vault, ident, require, sha, verify


@dataclass(frozen=True)
class Lease:
    audience: str
    project: str
    store: str
    expires: float
    scopes: frozenset


class PrivateObjects(Protocol):
    def create(self, encrypted: bytes) -> str: ...
    def read(self, key: str) -> bytes: ...
    def delete(self, key: str, etag: str) -> None: ...


def isolated_only():
    require(os.getenv("VISUAL_LAB") == "isolated-test")
    require(os.getenv("NODE_ENV") in (None, "test", "development"))
    require(not any(k in os.environ for k in (
        "VERCEL", "VERCEL_ENV", "VERCEL_TARGET_ENV", "VERCEL_OIDC_TOKEN",
        "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID")))


class FakeBlob:
    """Models claims AFTER verification. Only the test supervisor mints leases."""
    def __init__(self, folder, lease, *, access):
        isolated_only()
        require(access == "private" and folder.parent.as_posix() == "/tmp"
                and folder.name.startswith("visual-test-") and not folder.is_symlink()
                and folder.is_dir() and not folder.stat().st_mode & 0o077)
        self.folder, self.lease = folder, lease
        self.check("read")

    def check(self, scope):
        isolated_only()
        t = self.lease
        require(isinstance(t, Lease) and t.audience == "lab-blob" and t.project == "local-only"
                and t.store == "fake-store" and time.monotonic() < t.expires and scope in t.scopes)

    def path(self, key):
        require(re.fullmatch(r"obj-[0-9a-f]{48}", key))
        return self.folder / key

    def create(self, encrypted):
        self.check("create")
        key = "obj-" + ident()
        with self.path(key).open("xb") as f:
            f.write(encrypted)
            f.flush()
            os.fsync(f.fileno())
        fd = os.open(self.folder, os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
        require(self.read(key) == encrypted)
        return key

    def read(self, key):
        self.check("read")
        with os.fdopen(os.open(self.path(key), os.O_RDONLY | os.O_NOFOLLOW), "rb") as f:
            return f.read()

    def delete(self, key, etag):
        # Single maintenance process, offline only. No delete permission in the app.
        self.check("delete")
        require(sha(self.read(key)) == etag)
        self.path(key).unlink()


class BlobVault(Vault):
    def __init__(self, stack, **kwargs):
        isolated_only()
        super().__init__(stack, **kwargs)

    @property
    def objects(self) -> PrivateObjects:
        if not hasattr(self, "_objects"):
            lease = Lease("lab-blob", "local-only", "fake-store", time.monotonic() + 300,
                          frozenset({"create", "read"}))
            self._objects = FakeBlob(self.folder, lease, access="private")
        return self._objects

    def encode_version(self, item):
        rev = item["revision"]
        encrypted = self.encrypt("primary", item, "object:" + rev)
        key = self.objects.create(encrypted)
        return self.encrypt("primary", [key, sha(encrypted)], "pointer:" + rev)

    def read(self, rev):
        pointer, = self.db.execute("SELECT body FROM versions WHERE id=?", (rev,)).fetchone()
        key, digest = self.decrypt("primary", pointer, "pointer:" + rev)
        encrypted = self.objects.read(key)
        require(sha(encrypted) == digest)
        return verify(self.decrypt("primary", encrypted, "object:" + rev), rev)


class BlobGate(EditorGate):
    confirmed = None

    def confirm_fixture(self):
        # Separate test supervisor pipe. Never an HTTP command or a real identity check.
        require(self.key and self.session and not self.revoked)
        self.confirmed = self.key.credential_id

    def guard(self, cookie, role):
        super().guard(cookie, role)
        require(self.confirmed and self.confirmed == self.key.credential_id)
