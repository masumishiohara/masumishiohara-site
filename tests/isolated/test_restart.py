"""Kill actual loopback server processes. Never pass raw keys to a new process at spawn."""
import multiprocessing
import os
import signal
import sqlite3
import threading
import unittest
from contextlib import ExitStack, closing
from dataclasses import replace
from pathlib import Path
from unittest.mock import patch

from cryptography.exceptions import InvalidTag

from key_provider import TestKeyStore, WorkerKeys, serve_keys
from server import Gate, isolated
from vault import ORIGINAL, SOURCE, Vault, ident, locations, pack, sha

CTX = multiprocessing.get_context("spawn")
UNAVAILABLE = "安全に復元不可"


def summary(vault):
    head = vault.head()
    item = vault.read(head["revision"])
    return dict(head=head, sha256=item["sha256"], full=sha(pack(item)),
                placement={key: item[key] for key in (
                    "sourceTarget", "fitPercent", "offsetX", "offsetY", "paddingColor")})


def worker(paths, refs, keys, control, action, token, *, factory=Vault):
    """All hooks and direct vault access are confined to the test process."""
    def checkpoint(stage, **data):
        control.send(dict(stage=stage, pid=os.getpid(), **data))
        control.recv()  # Parent kills the process at this precise boundary.

    def open_vault(stack):
        vault = factory(stack, paths=paths, provider=WorkerKeys(keys), refs=refs,
                      create=action == "create")
        if action in ("recover", "half-restore"):
            if action == "half-restore":
                def interrupt(sql):
                    if sql.startswith("UPDATE journal SET status="):
                        checkpoint("half-restore")
                vault.db.set_trace_callback(interrupt)
            if not vault.recover():
                raise ValueError("already restored")
        return vault

    try:
        def closed_gate(origin, vault):
            gate = Gate(origin, vault)
            gate.revoke()  # Recovery has no interactive users.
            return gate

        with isolated("isolated-test", vault_factory=open_vault, gate_factory=closed_gate) as server:
            v = server.gate.vault
            if action == "create":
                data = ORIGINAL.with_name("009.jpg").read_bytes()
                meta = dict(sourceTarget=SOURCE, sha256=sha(data), mime="image/jpeg",
                            fitPercent=190, offsetX=.1, offsetY=-.05, paddingColor="#000000")
                before = summary(v)
                rev = v.upload(ident(), before["head"], data, meta, lambda: None)
                control.send(dict(stage="staged", before=before, revision=rev, pid=os.getpid()))
                failure = control.recv()
                if failure == "half-backup":
                    write = Path.open

                    def open_stream(path, *args, **kwargs):
                        stream = write(path, *args, **kwargs)
                        if path == v.backups / token and args == ("xb",):
                            original = stream.write

                            def partial(blob):
                                original(blob[:len(blob) // 2])
                                stream.flush()
                                os.fsync(stream.fileno())
                                checkpoint("half-backup")
                            stream.write = partial
                        return stream
                    with patch.object(Path, "open", open_stream):
                        v.switch(token, before["head"], rev, lambda: None)
                else:
                    if failure == "half-switch":
                        def interrupt(sql):
                            if sql == "COMMIT":
                                checkpoint("half-switch")
                        v.db.set_trace_callback(interrupt)
                    if failure == "bad-readback":
                        load = v.load_backup

                        def corrupt(operation, digest):
                            path = v.backups / operation
                            path.write_bytes(path.read_bytes()[:-1])
                            return load(operation, digest)
                        v.load_backup = corrupt
                    v.switch(token, before["head"], rev, lambda: None)
                checkpoint("switched", current=summary(v))
            else:
                control.send(dict(stage=action, current=summary(v), pid=os.getpid()))
    except (InvalidTag, ValueError, ConnectionError, sqlite3.DatabaseError, FileNotFoundError) as exc:
        # Only the exception class is diagnostic. Do not print data, keys or signed material.
        control.send(dict(stage=UNAVAILABLE, error=type(exc).__name__))
    finally:
        keys.close()
        control.close()


class ServerCase(unittest.TestCase):
    def setUp(self):
        stack = self.enterContext(ExitStack())
        self.paths = locations(stack)
        self.provider = TestKeyStore(stack)
        self.refs = self.provider.refs.copy()
        self.token = ident()
        self.db = self.paths[0] / "test.sqlite"
        self.backup = self.paths[1] / self.token
        self.original = sha(ORIGINAL.read_bytes())

    def tearDown(self):
        self.assertEqual(sha(ORIGINAL.read_bytes()), self.original)

    def start(self, action, offline=False, *, target=worker):
        supervisor, keys = CTX.Pipe()
        parent, child = CTX.Pipe()
        self.addCleanup(parent.close)
        process = CTX.Process(target=target, args=(self.paths, self.refs, keys, child, action, self.token))
        process.start()
        child.close()
        keys.close()
        self.addCleanup(self.stop, process)
        if offline:
            supervisor.close()
        else:
            thread = threading.Thread(target=serve_keys, args=(supervisor, self.provider, self.refs),
                                      daemon=True)
            thread.start()
            self.addCleanup(thread.join, 1)
        return process, parent

    @staticmethod
    def stop(process):
        if process.is_alive():
            process.kill()
        process.join(10)

    def receive(self, connection):
        self.assertTrue(connection.poll(20), "server timed out")
        return connection.recv()

    def finish(self, handles):
        process, pipe = handles
        result = self.receive(pipe)
        process.join(10)
        self.assertEqual(process.exitcode, 0)
        return result

    def crash(self, process):
        self.assertTrue(process.is_alive())
        self.stop(process)
        self.assertEqual(process.exitcode, -signal.SIGKILL)

    def switch(self, stage="switched"):
        process, pipe = self.start("create")
        staged = self.receive(pipe)
        self.assertEqual(staged["stage"], "staged")
        self.before = staged["before"]
        self.first_pid = process.pid
        pipe.send(stage)
        result = self.receive(pipe)
        if stage == "bad-readback":
            self.assertEqual(result, dict(stage=UNAVAILABLE, error="InvalidTag"))
            process.join(10)
            self.assertEqual(process.exitcode, 0)
            return
        self.assertEqual(result["stage"], stage)
        if stage == "switched":
            self.after = result["current"]
            self.assertEqual(self.after["head"], dict(revision=staged["revision"], epoch=1,
                                                     pending=self.token))
            self.assertEqual(self.after["sha256"], sha(ORIGINAL.with_name("009.jpg").read_bytes()))
        self.crash(process)

    def assert_restored(self, result):
        self.assertEqual(result["stage"], "recover")
        self.assertNotEqual(result["pid"], self.first_pid)
        expected = {**self.before, "head": {**self.before["head"], "epoch": 2}}
        self.assertEqual(result["current"], expected)
        self.assertEqual(expected["sha256"], self.original)
        self.assertEqual(self.finish(self.start("inspect"))["current"], expected)

    def snapshot(self):
        return {p: sha(p.read_bytes()) for folder in self.paths for p in folder.iterdir()}

    def denied(self, *, offline=False):
        saved = self.snapshot()
        report = self.finish(self.start("recover", offline=offline))
        self.assertEqual(report["stage"], UNAVAILABLE)
        self.assertIn(report["error"], {"ValueError", "InvalidTag", "ConnectionError", "FileNotFoundError"})
        self.assertEqual(self.snapshot(), saved)
        return report["error"]


class Restart(ServerCase):
    def test_restart_and_rotation(self):
        self.switch()
        for role in ("primary", "backup"):
            self.provider.rotate(role)
        self.assertEqual(self.finish(self.start("inspect"))["current"], self.after)
        # Damage the previous primary copy, forcing a restore from independent storage.
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("UPDATE versions SET body=? WHERE id=?", (b"damaged", self.before["head"]["revision"]))
        self.assert_restored(self.finish(self.start("recover")))
        self.denied()  # no second restore for the same operation

    def test_provider_unavailable_and_missing_keys(self):
        self.switch()
        self.assertEqual(self.denied(offline=True), "ConnectionError")
        for ref in self.refs.values():
            path = self.provider.path(ref)
            with self.subTest(role=ref.purpose):
                hidden = path.rename(path.with_suffix(".lost"))
                self.denied()
                hidden.rename(path)
        self.assert_restored(self.finish(self.start("recover")))

    def test_lost_wrapping_key(self):
        self.switch()
        self.provider.root = None
        self.denied()

    def test_wrong_key_material(self):
        self.switch()
        for role in ("primary", "backup"):
            real = self.provider.fetch
            with self.subTest(role=role), patch.object(self.provider, "fetch") as fetch:
                fetch.side_effect = lambda ref: os.urandom(32) if ref.purpose == role else real(ref)
                self.assertEqual(self.denied(), "InvalidTag")

    def test_substituted_wrapped_key(self):
        self.switch()
        backup = self.provider.path(self.refs["backup"])
        primary = self.provider.path(self.refs["primary"])
        self.assertNotEqual(primary, backup)
        # Same wrapping key, but the authenticated purpose and ID must differ.
        backup.write_bytes(primary.read_bytes())
        self.assertEqual(self.denied(), "ValueError")

    def test_forbidden_key_permissions(self):
        self.switch()
        key = self.provider.path(self.refs["primary"])
        key.chmod(0o640)
        self.assertEqual(self.denied(), "ValueError")

    def test_changed_epoch(self):
        self.switch()
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("UPDATE head SET epoch=epoch+1")
        self.assertEqual(self.denied(), "ValueError")

    def test_wrong_id_and_generation(self):
        self.switch()
        for role, ref in self.refs.items():
            for wrong in (replace(ref, key_id=ident()), replace(ref, generation=ref.generation + 1)):
                with self.subTest(role=role, generation=wrong.generation):
                    with patch.dict(self.refs, {role: wrong}):
                        self.denied()

    def test_missing_database_never_initializes(self):
        self.switch()
        self.db.rename(self.db.with_suffix(".lost"))
        self.denied()
        self.assertFalse(self.db.exists())

    def test_corruption_and_wrong_operation(self):
        self.switch()
        blob = self.backup.read_bytes()
        self.backup.write_bytes(blob[:-1])
        self.assertEqual(self.denied(), "InvalidTag")
        self.backup.write_bytes(blob)
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("UPDATE journal SET token=?", (ident(),))
        self.denied()

    def test_two_workers_and_replay(self):
        self.switch()
        jobs = [self.start("recover") for _ in range(2)]
        results = [self.finish(job) for job in jobs]
        self.assertCountEqual([r["stage"] for r in results], ["recover", UNAVAILABLE])
        self.assertIn(dict(stage=UNAVAILABLE, error="ValueError"), results)
        self.assert_restored(next(r for r in results if r["stage"] == "recover"))
        self.denied()

    def test_partial_backup(self):
        self.switch("half-backup")
        self.assertGreater(self.backup.stat().st_size, 0)
        self.assertEqual(self.finish(self.start("inspect"))["current"], self.before)
        self.denied()

    def test_failed_readback(self):
        self.switch("bad-readback")
        self.assertEqual(self.finish(self.start("inspect"))["current"], self.before)

    def test_uncommitted_switch(self):
        self.switch("half-switch")
        self.assertEqual(self.finish(self.start("inspect"))["current"], self.before)
        self.denied()

    def test_uncommitted_recovery(self):
        self.switch()
        process, pipe = self.start("half-restore")
        self.assertEqual(self.receive(pipe)["stage"], "half-restore")
        self.crash(process)
        self.assertEqual(self.finish(self.start("inspect"))["current"], self.after)
        self.assert_restored(self.finish(self.start("recover")))


if __name__ == "__main__":
    unittest.main(verbosity=2)
