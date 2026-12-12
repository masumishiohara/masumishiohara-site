"""Loopback fixture, started only by the isolated test runner."""
import base64
import json
import os
import secrets
import threading
import time
from collections import deque
from contextlib import ExitStack, contextmanager
from http.server import BaseHTTPRequestHandler, HTTPServer

import webauthn as wa
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria, PublicKeyCredentialDescriptor, UserVerificationRequirement,
)

from vault import LIMIT, Vault, ident, pack, require, sha

OWNER = "isolated-owner"
UV = UserVerificationRequirement.REQUIRED
RP = "localhost"


class Gate:
    def __init__(self, origin, vault):
        self.origin, self.vault = origin, vault
        self.invitation, self.csrf = ident(), ident()
        self.key = self.session = self.pending = None
        self.revoked = False
        self.roles = {"edit", "approve"}  # Operator policy. Never read from requests.
        self.now = time.monotonic
        self.hits = deque()
        self.audit = deque(maxlen=500)

    def revoke(self):
        self.revoked = True
        self.session = self.pending = None
        self.audit.append((self.now(), "revoke", True))

    def guard(self, cookie, role):
        require(not self.revoked and self.session and role in self.roles)
        sid, deadline = self.session
        require(self.now() < deadline and secrets.compare_digest(cookie, "__Host-lab=" + sid))

    def begin(self, body, cookie):
        action = body["action"]
        args = body.get("args", {})
        require(action in ("register", "login", "switch"))
        if action == "register":
            require(not self.key and self.invitation and secrets.compare_digest(body["invite"], self.invitation))
            self.invitation = None
            options = wa.generate_registration_options(
                rp_id=RP, rp_name="Isolated test only", user_name=OWNER, user_id=OWNER.encode(),
                authenticator_selection=AuthenticatorSelectionCriteria(user_verification=UV))
        else:
            require(self.key)
            if action == "switch":
                self.guard(cookie, "approve")
                require(set(args) == {"token", "expected", "revision"})
                require(self.vault.head() == args["expected"])
                require(self.vault.read(args["revision"])["parent"] == args["expected"])
            options = wa.generate_authentication_options(
                rp_id=RP, user_verification=UV,
                allow_credentials=[PublicKeyCredentialDescriptor(id=self.key.credential_id)])
        # The pending operation, including immutable revision and generation, is server-owned.
        self.pending = (action, args, options.challenge, self.now() + 60, cookie)
        return json.loads(wa.options_to_json(options))

    def finish(self, body, cookie):
        pending, self.pending = self.pending, None
        action, args, challenge, deadline, bound = pending
        require(self.now() < deadline and bound == cookie and set(body) == {"credential"})
        cred = body["credential"]
        client = json.loads(wa.base64url_to_bytes(cred["response"]["clientDataJSON"]))
        require(client.get("crossOrigin", False) is False and "topOrigin" not in client)
        common = dict(credential=cred, expected_challenge=challenge, expected_rp_id=RP,
                      expected_origin=self.origin, require_user_verification=True)
        if action == "register":
            require(not self.key)
            self.key = wa.verify_registration_response(**common)
            self.counter = self.key.sign_count
            return {"registered": True}
        require(wa.base64url_to_bytes(cred["id"]) == self.key.credential_id)
        handle = cred["response"].get("userHandle")
        require(handle is None or wa.base64url_to_bytes(handle) == OWNER.encode())
        verified = wa.verify_authentication_response(
            credential_public_key=self.key.credential_public_key,
            credential_current_sign_count=self.counter, **common)
        require(verified.credential_id == self.key.credential_id and verified.new_sign_count > self.counter)
        self.counter = verified.new_sign_count
        require(self.now() < deadline)
        if action == "login":
            self.session = (ident(), self.now() + 300)
            return {"owner": OWNER}

        def guard():
            self.guard(cookie, "approve")
            require(self.now() < deadline)

        guard()
        self.vault.switch(args["token"], args["expected"], args["revision"], guard)
        self.audit.append((self.now(), "switch", sha(pack(args))))
        return self.vault.head()

    def process(self, headers, path, reader):
        now = self.now()
        while self.hits and now - self.hits[0] >= 60:
            self.hits.popleft()
        require(len(self.hits) < 50)
        self.hits.append(now)
        require(not self.revoked and path in ("/begin", "/finish", "/upload"))
        for key, value in {"Host": self.origin[7:], "Origin": self.origin,
                           "Content-Type": "application/json", "X-Lab-CSRF": self.csrf}.items():
            require(headers.get_all(key) == [value])
        require(not headers.get("Transfer-Encoding") and len(headers.get_all("Content-Length", [])) == 1)
        cookie = headers.get("Cookie", "")
        if path == "/upload":
            self.guard(cookie, "edit")
        length = int(headers["Content-Length"])
        require(0 < length <= (4 * ((LIMIT + 2) // 3) + 32000 if path == "/upload" else 32000))
        raw = reader.read(length)
        require(len(raw) == length)
        body = json.loads(raw)
        if path == "/begin":
            return self.begin(body, cookie)
        if path == "/finish":
            return self.finish(body, cookie)
        return self.upload(body, cookie)

    def upload(self, body, cookie):
        require(set(body) == {"token", "expected", "image", "meta"})
        data = base64.b64decode(body["image"], validate=True)
        rev = self.vault.upload(body["token"], body["expected"], data, body["meta"],
                                lambda: self.guard(cookie, "edit"))
        return {"revision": rev}


class Handler(BaseHTTPRequestHandler):
    timeout = 5

    def log_message(self, *_):
        pass

    def do_GET(self):
        # Empty origin for Chromium WebAuthn. No file serving.
        self.send_response(200 if self.path == "/" and self.headers.get("Host") ==
                           self.server.gate.origin[7:] else 404)
        self.send_header("Content-Type", "text/html")
        self.send_header("Content-Security-Policy", "default-src 'none'; connect-src 'self'; frame-ancestors 'none'")
        self.end_headers()

    def do_POST(self):
        gate = self.server.gate
        try:
            result = gate.process(self.headers, self.path, self.rfile)
        except Exception:
            # Deliberately do not expose validation errors, credentials or image bytes.
            result = None
        event = self.path if self.path in ("/begin", "/finish", "/upload") else "unknown"
        gate.audit.append((gate.now(), event, bool(result)))
        self.send_response(200 if result else 403)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", "application/json")
        if result and result.get("owner") == OWNER:
            self.send_header("Set-Cookie", "__Host-lab=" + gate.session[0] +
                             "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=300")
        self.end_headers()
        try:
            self.wfile.write(pack(result))
        except ConnectionError:
            gate.audit.append((gate.now(), "response-lost", False))


@contextmanager
def isolated(mode=None, *, vault_factory=Vault, gate_factory=Gate):
    require(mode == "isolated-test" and not os.getenv("VERCEL") and os.getenv("NODE_ENV") != "production")
    with ExitStack() as stack:
        vault = vault_factory(stack)
        server = stack.enter_context(HTTPServer(("127.0.0.1", 0), Handler))
        server.gate = gate_factory(f"http://localhost:{server.server_port}", vault)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield server
        finally:
            server.shutdown()
            thread.join()
