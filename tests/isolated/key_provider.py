"""Test-only key boundary. No cloud credentials, network service or production keys."""
import json
import os
import secrets
import tempfile
from dataclasses import dataclass
from pathlib import Path

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

PURPOSES = ("primary", "backup")


@dataclass(frozen=True)
class KeyRef:
    purpose: str
    key_id: str
    generation: int

    def aad(self, label):
        return json.dumps(["lab-v1", self.purpose, self.key_id, self.generation, label],
                          separators=(",", ":")).encode()


class TestKeyStore:
    """Owned by the test supervisor. Its wrapping key never enters a server worker."""

    def __init__(self, stack):
        self.directory = Path(stack.enter_context(
            tempfile.TemporaryDirectory(prefix="visual-keys-", dir="/tmp")))
        self.root = AESGCM(os.urandom(32))
        self.refs = {}
        for purpose in PURPOSES:
            self.rotate(purpose)

    def rotate(self, purpose):
        if purpose not in PURPOSES:
            raise ValueError("unknown purpose")
        old = self.refs.get(purpose)
        ref = KeyRef(purpose, old.key_id if old else secrets.token_hex(24),
                     old.generation + 1 if old else 1)
        nonce = os.urandom(12)
        wrapped = nonce + self.root.encrypt(nonce, os.urandom(32), ref.aad("wrapped"))
        with self.path(ref).open("xb") as out:
            os.fchmod(out.fileno(), 0o600)
            out.write(wrapped)
            out.flush()
            os.fsync(out.fileno())
        self.refs[purpose] = ref
        return ref

    def path(self, ref):
        return self.directory / f"{ref.key_id}.{ref.generation}"

    def fetch(self, ref):
        # Only the supervisor's trusted namespace can select a file.
        if self.root is None:
            raise ValueError("wrapping key lost")
        active = self.refs[ref.purpose]
        if (ref.key_id != active.key_id or type(ref.generation) is not int
                or not 1 <= ref.generation <= active.generation):
            raise ValueError("unknown key version")
        path = self.path(ref)
        if path.is_symlink() or path.stat().st_mode & 0o077:
            raise PermissionError("unsafe key file")
        blob = path.read_bytes()
        return self.root.decrypt(blob[:12], blob[12:], ref.aad("wrapped"))


class WorkerKeys:
    """One private pipe per spawned worker. No wrapping key or key files passed in."""

    def __init__(self, pipe):
        self.pipe = pipe

    def fetch(self, ref):
        try:
            self.pipe.send_bytes(ref.aad("request"))
            if not self.pipe.poll(5):
                raise TimeoutError("provider unavailable")
            key = self.pipe.recv_bytes(32)
        except (EOFError, OSError) as exc:
            raise ConnectionError("provider unavailable") from exc
        if len(key) != 32:
            raise ValueError("key unavailable")
        return key


def serve_keys(pipe, provider, allowed):
    # No pickle from the client, no arbitrary key lookup, no logging of key material.
    requests = {ref.aad("request"): ref for ref in allowed.values()}
    with pipe:
        try:
            while True:
                request = pipe.recv_bytes(256)
                try:
                    key = provider.fetch(requests[request])
                except (OSError, KeyError, ValueError, InvalidTag):
                    key = b""
                pipe.send_bytes(key)
        except (EOFError, OSError):
            return
