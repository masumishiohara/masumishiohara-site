"""Exercise the exact downloadable bytes in Windows cmd.exe, without GitHub credentials."""
import hashlib
import os
from pathlib import Path
import subprocess as sp
import sys
import tempfile
import time
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
CMD = "start-masumi-cms.cmd"
BRANCH = "feat/issue47-unified-sanity-stage-20261214"
raw = sp.check_output(["git", "show", "HEAD:" + CMD], cwd=ROOT)
assert raw == (ROOT / CMD).read_bytes()
assert raw.isascii() and raw.startswith(b"@echo off\r\n")
assert raw.endswith(b"\r\n") and b"\n" not in raw.replace(b"\r\n", b"")
assert b"\r" not in raw.replace(b"\r\n", b"")
assert b"chcp" not in raw.lower()
print("Raw ASCII CRLF SHA-256", hashlib.sha256(raw).hexdigest(), flush=True)
cp = sys.argv[1]
assert cp in ("932", "65001") and os.name == "nt"

# Stand in for the GitHub CLI only. Clone exclusively from the disposable
# local bare repository. Run the real Node owner check, npm ci and Next server.
shim = r'''
using System;
using System.Diagnostics;
class Gh {
  static int Main(string[] a) {
    if (a[0]=="auth" && a[1]=="status") return 0;
    if (a[0]=="api" && a[1]=="--hostname" && a[2]=="github.com" && a[3]=="user") {
      Console.WriteLine(Environment.GetEnvironmentVariable("TEST_ACCOUNT"));
      return 0;
    }
    if (a.Length==10 && a[0]=="repo" && a[1]=="clone" &&
        a[2]=="masumishiohara/masumishiohara-site" && a[6]=="--branch") {
      var psi = new ProcessStartInfo("git.exe", "clone --branch "+a[7]+" \""+
        Environment.GetEnvironmentVariable("TEST_ORIGIN")+"\" \""+a[3]+"\"");
      psi.UseShellExecute=false;
      var child = Process.Start(psi);
      child.WaitForExit();
      return child.ExitCode;
    }
    return 2;
  }
}
'''
base = Path(tempfile.mkdtemp(prefix="cms-"))
bin_dir = base / "bin"
bin_dir.mkdir()
download = base / "作品 管理 (1)"
download.mkdir()
(download / CMD).write_bytes(raw)
origin = base / "origin.git"
sp.run(["git","clone","--bare","--quiet",str(ROOT),str(origin)],check=True)
sp.run(["git","-C",str(origin),"update-ref","refs/heads/"+BRANCH,"HEAD"],check=True)
compiler = Path(os.environ["SystemRoot"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
source = base / "gh.cs"
source.write_text(shim, encoding="ascii")
sp.run([str(compiler),"/nologo","/out:"+str(bin_dir / "gh.exe"),str(source)],check=True)
env = dict(os.environ, LOCALAPPDATA=str(base / "本人 Profile"), TEST_ORIGIN=str(origin),
           TEST_ACCOUNT="1", NEXT_TELEMETRY_DISABLED="1")
for key in ("GH_TOKEN","GITHUB_TOKEN","SANITY_WRITE_TOKEN","SANITY_CMS_RELEASE_TOKEN"):
    env.pop(key,None)
env["PATH"] = str(bin_dir) + os.pathsep + env["PATH"]
# cmd.exe needs its own console for chcp, even on a headless runner.
(download / "test.cmd").write_bytes((
    "@echo off\r\nchcp "+cp+" >nul || exit /b 86\r\nchcp\r\ncall "+CMD+
    "\r\nset saved=%errorlevel%\r\nchcp\r\nexit /b %saved%\r\n").encode("ascii"))


def run(label, expected=None, **changes):
    log = base / (label+".log")
    with log.open("wb") as stream:
        child = sp.Popen([os.environ["ComSpec"],"/d","/c","test.cmd"], cwd=download,
                         creationflags=sp.CREATE_NEW_CONSOLE, env={**env,**changes},
                         stdin=sp.PIPE, stdout=stream, stderr=sp.STDOUT)
    try:
        limit = time.monotonic() + (90 if expected else 720)
        while time.monotonic() < limit:
            out = log.read_bytes()
            if child.poll() is not None:
                raise AssertionError("CMD closed unexpectedly: "+str(child.returncode))
            assert b"is not recognized" not in out and b"was unexpected" not in out
            assert b"cannot find the batch label" not in out.lower()
            if b"Press any key" in out:
                assert expected and expected in out
                time.sleep(1)
                assert child.poll() is None, "Failure did not pause"
                child.communicate(input=b"\r\n",timeout=15)
                assert child.returncode == 1
                out = log.read_bytes()
                assert cp.encode() in out.splitlines()[-1]
                break
            if not expected and b"http://127.0.0.1:3015/ja/kanri-demo/visual/batch" in out:
                opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
                with opener.open("http://127.0.0.1:3015/",timeout=45) as response:
                    assert response.status == 200
                assert b"Checking for updates" in out
                break
            time.sleep(0.4)
        else:
            raise TimeoutError(label)
        assert cp.encode() in out.splitlines()[0]
        print("PASS",cp,label,flush=True)
    except Exception:
        print(log.read_bytes()[-1800:].decode("ascii",errors="replace"),flush=True)
        raise
    finally:
        if child.poll() is None:
            sp.run(["taskkill.exe","/pid",str(child.pid),"/t","/f"],stdout=sp.DEVNULL)
            child.wait(timeout=20)


run("missing Git pauses", b"Git for Windows is required", PATH=os.environ["SystemRoot"]+"\\System32")
run("first checkout and non-owner denial pause", b"Node.js exit code 1")
run("existing checkout and real CMS startup", TEST_ACCOUNT="284662536")
