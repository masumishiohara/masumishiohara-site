"""Three independent restorations of the four 16:00 JST source snapshots.

Run python3 verify_restore.py with Git and network access. The adjacent gallery.csv
is pinned to f72f571641c7249b1d18a8bddc182bd8fedd6db5, docs/timecapsule/
2026-12-16-1357/gallery.csv. Only the 4 pinned branches are fetched each time.
No checkout hooks, npm scripts, application, databases or site requests are used.
CSV reports list every actual file checked and every matched gallery item.
"""
import csv
import hashlib
import os
import subprocess
import tempfile
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REMOTE = "https://github.com/masumishiohara/masumishiohara-site.git"
PREFIX = "refs/heads/safety/timecapsule-20261216-1600-pre-security-"
PINS = {
    "main": "57f2a3e0823d0ce83eccf60439f505822af17176",
    "pr63": "e64a97dde2c929a566717ec3d4e7a14975a76736",
    "pr64": "aa0ef399d42a7d0d3f90ddd643584cb77e0252e9",
    "pr65": "22390ba444908e3324aa7fc51b6f9b3addf336d1",
}
REFS = {name: PREFIX + name + "-" + sha[:7] for name, sha in PINS.items()}
CATALOG_DIGEST = "ffcd1f67c394bb07279997f0f5dd5d1f749863262f1242a036f46f68e6f0da45"


def require(ok, item):
    if not ok:
        raise RuntimeError("Verification failed: " + str(item))


def now():
    return datetime.now(timezone(timedelta(hours=9))).isoformat(timespec="seconds")


def git(cwd, *args):
    env = os.environ.copy()
    for key in ("GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR", "GIT_INDEX_FILE",
                "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES"):
        env.pop(key, None)
    return subprocess.check_output(
        ["git", "-c", "core.autocrlf=false", "-c", "core.hooksPath=/dev/null",
         "-c", "fetch.fsckObjects=true", *args], cwd=cwd, env=env)


def catalog():
    path = ROOT / "gallery.csv"
    require(hashlib.sha256(path.read_bytes()).hexdigest() == CATALOG_DIGEST, "catalog")
    with path.open(encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))
    items = {"public" + row["path"]: row for row in rows}
    require(len(rows) == len(items) == len({row["id"] for row in rows}) == 178, "IDs")
    require(len({Path(path).parent for path in items}) == 12, "series")
    return items


def verify_files(repo, sha, items):
    expected = {}
    for record in git(repo, "ls-tree", "-r", "-z", sha).split(b"\0"):
        if not record:
            continue
        meta, raw = record.split(b"\t", 1)
        mode, kind, oid = meta.decode().split()
        name = raw.decode()
        require(kind == "blob" and mode in {"100644", "100755"}, name)
        expected[name] = (mode, oid)
    require({key for key in expected if key.startswith("public/gallery/")} == set(items),
            "gallery paths")
    with tempfile.TemporaryDirectory(dir=repo.parent) as target:
        git(repo, "read-tree", sha)
        git(repo, "checkout-index", "--all", "--prefix=" + target + "/")
        actual = {f.relative_to(target).as_posix() for f in Path(target).rglob("*")
                  if f.is_symlink() or not f.is_dir()}
        require(actual == set(expected), "file list")
        rows = []
        for name, (mode, oid) in sorted(expected.items()):
            f = Path(target) / name
            require(f.is_file() and not f.is_symlink(), name)
            require(bool(f.stat().st_mode & 0o111) == (mode == "100755"), name)
            data = f.read_bytes()
            blob = hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()
            require(blob == oid, name)
            digest = hashlib.sha256(data).hexdigest()
            item = items.get(name)
            if item:
                require(digest == item["sha256"] and len(data) == int(item["size"]), name)
            rows.append([name, mode, len(data), blob, digest, item["id"] if item else ""])
        return rows


def main():
    items = catalog()
    previous = {}
    with (ROOT / "summary.csv").open("w", newline="", encoding="utf-8") as summary, \
         (ROOT / "files.csv").open("w", newline="", encoding="utf-8") as files:
        writer, manifest = [csv.writer(f, lineterminator="\n") for f in (summary, files)]
        writer.writerow(["cycle", "start_jst", "checked_jst", "version", "remote_ref",
                         "commit", "tree", "files", "bytes", "matched_images", "result"])
        manifest.writerow(["cycle", "version", "path", "git_mode", "size", "git_blob",
                           "sha256", "gallery_id"])
        for cycle in range(1, 4):
            with tempfile.TemporaryDirectory() as directory:
                started = now()
                repo = Path(directory) / "repo"
                git(directory, "init", "-q", "--template=", str(repo))
                advertised = git(repo, "ls-remote", "--heads", REMOTE, *REFS.values())
                require(set(advertised.decode().splitlines()) ==
                        {PINS[k] + "\t" + v for k, v in REFS.items()}, "remote branch pins")
                print("Fresh fetch", cycle, started, flush=True)
                git(repo, "fetch", "-q", "--no-tags", "--depth=1", REMOTE,
                    *[ref + ":refs/heads/" + name for name, ref in REFS.items()])
                require(not (repo / ".git/objects/info/alternates").exists(), "shared objects")
                git(repo, "fsck", "--full", "--no-dangling")
                for name, sha in PINS.items():
                    require(git(repo, "rev-parse", name).decode().strip() == sha, name)
                    tree = git(repo, "rev-parse", sha + "^{tree}").decode().strip()
                    rows = verify_files(repo, sha, items)
                    require(previous.setdefault(name, rows) == rows, "repeat " + name)
                    manifest.writerows([[cycle, name, *row] for row in rows])
                    writer.writerow([cycle, started, now(), name, REFS[name], sha, tree,
                                     len(rows), sum(r[2] for r in rows),
                                     sum(bool(r[-1]) for r in rows), "PASS"])
                    files.flush()
                    summary.flush()
                    print(cycle, name, len(rows), "files and 178 gallery hashes OK", flush=True)


if __name__ == "__main__":
    main()
