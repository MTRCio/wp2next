#!/usr/bin/env python3
"""wp2next self-test: checks that the skill's Python scripts work on this machine. Python 3.9+, stdlib only.

    selftest.py              run every check (about 10 seconds; touches only a temporary folder)
    selftest.py --quiet      print failures and the summary only
    selftest.py --keychain   also round-trip a throwaway macOS keychain item (deleted afterwards)
    selftest.py --next-env DIR
                             also check that @next/env (resolved from DIR, e.g. apps/web) reads an
                             env-file back exactly. Needs node.

What it covers: every script's --help; secrets.py dotenv backend (put via stdin, has, list, run with
exit codes, env-file round trip with $, quotes, newlines, CR, unicode); fsutil.py (copy-tree,
replace, image-size, random-hex, which); export-wp.py argument parsing and connection choice
(socket vs TCP, Windows rules) without a database; gtm-container.py writing its UTF-8 README;
scrub-check.py --self-test; and Windows-only rules simulated on any OS.

Child scripts run without PYTHONIOENCODING/PYTHONUTF8, so code that relies on the system encoding
fails here the way it would on Windows. To be stricter on macOS/Linux, make the default encoding
ASCII: LANG=C LC_ALL=C PYTHONCOERCECLOCALE=0 python3 -X utf8=0 selftest.py (passed on to the children).

Exit 0 = all passed (skips allowed), 1 = something failed.
"""

from __future__ import annotations

import argparse
import contextlib
import importlib.util
import io
import json
import os
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import traceback
import zlib

SCRIPTS = os.path.dirname(os.path.abspath(__file__))
SKILL = os.path.dirname(SCRIPTS)
REFS = os.path.join(SKILL, "references")
IS_WIN = os.name == "nt"

RESULTS = []
QUIET = False


def report(status, name, detail=""):
    RESULTS.append((status, name, detail))
    if QUIET and status != "FAIL":
        return
    print("%-4s %s%s" % (status, name, (": " + detail) if detail else ""), flush=True)


def check(name):
    def deco(fn):
        def run(*a, **kw):
            try:
                r = fn(*a, **kw)
                if isinstance(r, tuple) and r and r[0] == "SKIP":
                    report("SKIP", name, r[1])
                else:
                    report("PASS", name, r if isinstance(r, str) else "")
            except AssertionError as e:
                report("FAIL", name, str(e) or "assertion failed")
            except Exception as e:  # noqa: BLE001
                report("FAIL", name, "%s: %s" % (type(e).__name__, e) + ("\n" + traceback.format_exc() if not QUIET else ""))
        run.__name__ = fn.__name__
        return run
    return deco


def load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def child_env(**extra):
    env = {k: v for k, v in os.environ.items() if k not in ("PYTHONIOENCODING", "PYTHONUTF8")}
    if not sys.flags.utf8_mode and sys.version_info >= (3, 7):
        env["PYTHONUTF8"] = "0"    # pass -X utf8=0 on, so children see the same encoding rules
    for k in list(env):
        if k.startswith("WP2NEXT_"):
            del env[k]
    env.update(extra)
    return env


def py(args, env=None, stdin=None, cwd=None):
    """Run a Python script with this interpreter. Returns (rc, stdout bytes, stderr bytes)."""
    r = subprocess.run([sys.executable] + args, input=stdin, capture_output=True,
                       env=env or child_env(), cwd=cwd, timeout=120)
    return r.returncode, r.stdout, r.stderr


def u(b):
    return b.decode("utf-8", "replace")


# --- --help for every script ----------------------------------------------------------------------

HELP = [
    ("scripts/config.py", ["--help"]), ("scripts/version.py", ["--help"]), ("scripts/report.py", ["--help"]),
    ("scripts/scrub-check.py", ["--help"]), ("scripts/status-dashboard.py", ["--help"]),
    ("scripts/secrets.py", ["--help"]), ("scripts/fsutil.py", ["--help"]), ("scripts/selftest.py", ["--help"]),
    ("references/export-wp.py", ["--help"]), ("references/gtm-container.py", ["--help"]),
]


def check_help():
    for rel, args in HELP:
        @check("help: %s %s" % (rel, " ".join(args)))
        def one(rel=rel, args=args):
            path = os.path.join(SKILL, *rel.split("/"))
            if not os.path.exists(path):
                return ("SKIP", "not present")
            rc, out, err = py([path] + args)
            assert rc == 0, "exit %d: %s" % (rc, u(err)[-400:])
            assert out.strip(), "no output"
            out.decode("utf-8")
        one()


# --- secrets.py (dotenv) --------------------------------------------------------------------------

TRICKY = {
    "PLAIN": "abc123",
    "DOLLAR": 'a$b "c" $HOME ${X}',
    "MULTI": "it's $x\nline2",
    "UNI": "ünïcødé ✓ 日本 →",
    "CR": "cr\rinside",
    "BACKSLASH": "ends\\",
    "SPACES": "  leading and trailing  ",
}
UNWRITABLE = {"ALLQ": "a'b`c\"d"}


@check("secrets: dotenv put/has/list/run/env-file round trip")
def check_secrets_dotenv(next_env_dir=None):
    sec = os.path.join(SCRIPTS, "secrets.py")
    tmp = tempfile.mkdtemp(prefix="wp2next-selftest-")
    try:
        store = os.path.join(tmp, "store", "s.env")
        env = child_env(WP2NEXT_SECRETS_BACKEND="dotenv", WP2NEXT_CODE="selftest", WP2NEXT_DOTENV_STORE=store)
        for k, v in list(TRICKY.items()) + list(UNWRITABLE.items()):
            rc, _, err = py([sec, "put", k], env, (v + "\r\n").encode("utf-8"))
            assert rc == 0, "put %s: %s" % (k, u(err))
        rc, _, err = py([sec, "put", "EMPTY"], env, b"\n")
        assert rc == 2 and b"empty value" in err, "empty value was accepted"
        rc, _, _ = py([sec, "put", "9BAD"], env, b"x")
        assert rc == 2, "bad key name accepted"
        rc, out, _ = py([sec, "list"], env)
        assert u(out).split() == sorted(list(TRICKY) + list(UNWRITABLE)), "list: %r" % u(out)
        assert py([sec, "has", "PLAIN"], env)[0] == 0 and py([sec, "has", "NOPE"], env)[0] == 1, "has"
        rc, _, err = py([sec, "get", "PLAIN"], env)
        assert rc == 2 and b"no 'get'" in err, "get is not refused"
        # run: every value arrives exactly; the child's exit code comes back.
        dump = os.path.join(tmp, "dump.json")
        code = ("import os,json,sys; json.dump({k: os.environ.get(k) for k in sys.argv[2:]}, "
                "open(sys.argv[1],'w',encoding='utf-8'))")
        rc, _, err = py([sec, "run", "--", sys.executable, "-c", code, dump] + list(TRICKY) + list(UNWRITABLE), env)
        assert rc == 0, "run: %s" % u(err)
        with open(dump, encoding="utf-8") as fh:
            got = json.load(fh)
        want = dict(TRICKY, **UNWRITABLE)
        bad = [k for k in want if got.get(k) != want[k]]
        assert not bad, "run changed values of %s" % bad
        rc, _, _ = py([sec, "run", "--", sys.executable, "-c", "import sys; sys.exit(7)"], env)
        assert rc == 7, "run lost the exit code (got %d)" % rc
        rc, _, _ = py([sec, "run", "--", "wp2next-no-such-program"], env)
        assert rc == 127, "missing program: exit %d, want 127" % rc
        # env-file: refuses an unignored file in a git repo, keeps other lines, refuses ALLQ.
        app = os.path.join(tmp, "app")
        os.makedirs(app)
        target = os.path.join(app, ".env.local")
        if shutil.which("git"):
            subprocess.run(["git", "init", "-q", app], capture_output=True)
            rc, _, err = py([sec, "env-file", target], env, cwd=app)
            assert rc == 2 and b"not gitignored" in err, "unignored env-file was written"
            with open(os.path.join(app, ".gitignore"), "w", encoding="utf-8") as fh:
                fh.write(".env*\n")
        else:
            env["WP2NEXT_ALLOW_UNIGNORED"] = "1"
        with open(target, "w", encoding="utf-8", newline="") as fh:
            fh.write("KEEP=1\r\nPLAIN=old\r\n# comment\r\n")
        rc, _, err = py([sec, "env-file", target], env, cwd=app)
        assert rc == 1 and b"ALLQ" in err, "env-file should write all but ALLQ and exit 1 (rc %d)" % rc
        secmod = load(sec, "wp2next_secrets_selftest")
        back = secmod.parse(target, v2=True)
        assert back.get("KEEP") == "1", "env-file dropped an existing line"
        bad = [k for k in TRICKY if back.get(k) != TRICKY[k]]
        assert not bad, "env-file round trip changed %s" % bad
        assert "ALLQ" not in back, "ALLQ written although no quoting reads it back"
        with open(target, "rb") as fh:
            raw = fh.read()
        assert b"\r" not in raw.replace(b"\\r", b""), "raw CR written (dotenv would turn it into LF)"
        rc, _, _ = py([sec, "env-file", target], env, cwd=app)
        with open(target, encoding="utf-8") as fh:
            assert fh.read().count("keys from wp2next") == 1, "header duplicated on rewrite"
        # the wrapper keeps working where bash exists
        bash = shutil.which("bash")
        if bash and not IS_WIN:
            r = subprocess.run([bash, os.path.join(SCRIPTS, "secrets.sh"), "list"], capture_output=True, env=env)
            assert r.returncode == 0 and b"PLAIN" in r.stdout, "secrets.sh wrapper: %s" % u(r.stderr)
        if next_env_dir:
            return next_env_check(next_env_dir, app)
        return ""
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def next_env_check(next_env_dir, app):
    node = shutil.which("node")
    if not node:
        return "node not found; @next/env check skipped"
    js = r"""
const path = require("path");
let mod;
const from = [process.argv[1]];
try { from.push(path.dirname(require.resolve("next/package.json", { paths: [process.argv[1]] }))); } catch (e) {}
for (const p of from) { try { mod = require(require.resolve("@next/env", { paths: [p] })); break; } catch (e) {} }
if (!mod) { console.log("SKIP"); process.exit(0); }
const want = JSON.parse(process.argv[3]);
for (const k of Object.keys(want)) delete process.env[k];
const r = mod.loadEnvConfig(process.argv[2], true, { info() {}, error() {} }, true);
const bad = Object.keys(want).filter((k) => r.combinedEnv[k] !== want[k]);
console.log(bad.length ? "BAD " + bad.join(",") : "OK");
"""
    r = subprocess.run([node, "-e", js, os.path.abspath(next_env_dir), app, json.dumps(TRICKY)],
                       capture_output=True, timeout=60)
    out = u(r.stdout).strip()
    assert r.returncode == 0, "node failed: %s" % u(r.stderr)[-300:]
    if out == "SKIP":
        return "@next/env not resolvable from %s; skipped that part" % next_env_dir
    assert out == "OK", "@next/env read back differently: %s" % out
    return "@next/env reads every value back exactly"


@check("secrets: dotenv quoting rules")
def check_quoting():
    s = load(os.path.join(SCRIPTS, "secrets.py"), "wp2next_secrets_q")
    assert s.q("abc-1.2/x:y@z") == "abc-1.2/x:y@z"
    assert s.q("a b") == "'a b'"
    assert s.q("$x") == "'\\$x'"
    assert s.q("it's") == "`it's`"
    assert s.q("a\rb") == '"a\\rb"', "CR must use double quotes"
    assert s.q("a'b\rc").startswith('"')
    try:
        s.q("a'b`c\"d", "K")
        raise AssertionError("unwritable value was quoted")
    except s.Unwritable:
        pass
    assert s.q("a'b`c\"d", "K", store=True).startswith(s.B64)
    assert s.json_keys('{"envs":[{"key":"A"},{"key":"DOPPLER_X"},{"name":"B"}]}') == ["A", "B"]


@check("secrets: Windows rules (simulated)")
def check_secrets_windows_sim():
    s = load(os.path.join(SCRIPTS, "secrets.py"), "wp2next_secrets_win")
    s.IS_WIN = True
    for args in (["C:\\x\\pnpm.CMD", "a&b"], ["C:\\x\\vercel.cmd", "50%"], ["C:\\x\\y.bat", 'say "hi"']):
        try:
            with contextlib.redirect_stderr(io.StringIO()):
                s._check_batch(args)
            raise AssertionError("cmd.exe metacharacters passed to %s" % args[0])
        except SystemExit:
            pass
    s._check_batch(["C:\\x\\pnpm.cmd", "build", "--filter", "@abc/web"])
    s._check_batch(["C:\\x\\node.exe", "-e", "a&b|c"])   # .exe gets its arguments unchanged
    # npm/pnpm .cmd shims start node + the script directly, so cmd.exe never re-parses arguments
    tmp = tempfile.mkdtemp(prefix="wp2next-selftest-")
    try:
        js = os.path.join(tmp, "node_modules", "vercel", "dist", "vc.js")
        os.makedirs(os.path.dirname(js))
        open(js, "w").close()
        open(os.path.join(tmp, "node.exe"), "w").close()
        shim = os.path.join(tmp, "vercel.cmd")
        with open(shim, "w", encoding="utf-8", newline="\r\n") as fh:
            fh.write('@ECHO off\nIF EXIST "%dp0%\\node.exe" (\n  SET "_prog=%dp0%\\node.exe"\n)\n'
                     'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  '
                     '"%dp0%\\node_modules\\vercel\\dist\\vc.js" %*\n')
        got = s.npm_shim_target(shim)
        assert got and os.path.samefile(got[1], js) and got[0].endswith("node.exe"), "npm shim: %s" % got
        arg = 'fetch(u,{h:{"x":process.env.A||""}})'
        args = s.resolve_program([shim, "run", arg])
        assert args[1:] == [got[1], "run", arg], args
        s._check_batch(args)   # node.exe now: quotes and || pass through
        pn = os.path.join(tmp, "pnpm.cmd")
        with open(pn, "w", encoding="utf-8") as fh:
            fh.write('@SETLOCAL\n"%~dp0\\node_modules\\vercel\\dist\\vc.js" %*\n')
        assert s.npm_shim_target(pn), "pnpm-style shim not recognized"
        other = os.path.join(tmp, "tool.cmd")
        with open(other, "w", encoding="utf-8") as fh:
            fh.write("@echo off\necho hi\n")
        assert s.npm_shim_target(other) is None, "plain .cmd treated as a shim"
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    assert "Windows" in s.perm_note()
    s.IS_MAC = False
    try:
        with contextlib.redirect_stderr(io.StringIO()):
            s.Keychain("wp2next/x")
        raise AssertionError("keychain backend allowed off macOS")
    except SystemExit:
        pass
    saved = os.environ.pop("WP2NEXT_DOTENV_STORE", None)
    try:
        assert s.Dotenv("wp2next/abc").store().endswith(os.path.join("wp2next", "secrets", "wp2next", "abc.env"))
    finally:
        if saved is not None:
            os.environ["WP2NEXT_DOTENV_STORE"] = saved


@check("secrets: keychain round trip (throwaway item)")
def check_keychain():
    if sys.platform != "darwin" or not shutil.which("security"):
        return ("SKIP", "macOS only")
    sec = os.path.join(SCRIPTS, "secrets.py")
    ns = "wp2next-selftest-%s" % os.urandom(4).hex()
    env = child_env(WP2NEXT_SECRETS_BACKEND="keychain", WP2NEXT_SECRETS_NAMESPACE=ns)
    vals = {"K_PLAIN": "plain123", "K_UNI": "ünï ✓ 日本", "K_QUOTE": "a\"b\\c $x 'q", "K_HEXLIKE": "deadbeef"}
    user = os.environ.get("USER") or os.environ.get("LOGNAME") or ""
    try:
        for k, v in vals.items():
            rc, _, err = py([sec, "put", k], env, v.encode("utf-8"))
            assert rc == 0, "put %s: %s" % (k, u(err))
        rc, _, _ = py([sec, "put", "K_NL"], env, b"a\nb")
        assert rc == 2, "newline value accepted"
        rc, out, _ = py([sec, "list"], env)
        assert u(out).split() == sorted(vals), "list: %r" % u(out)
        code = "import os,json; print(json.dumps({k: os.environ.get(k) for k in %r}))" % sorted(vals)
        rc, out, err = py([sec, "run", "--", sys.executable, "-c", code], env)
        assert rc == 0 and json.loads(u(out)) == vals, "run: values differ"
    finally:
        for k in list(vals) + ["K_NL"]:
            subprocess.run(["security", "delete-generic-password", "-a", user, "-s", "%s/%s" % (ns, k)],
                           capture_output=True)
    rc, out, _ = py([sec, "list"], env)
    assert not u(out).strip(), "throwaway items left in the keychain"


# --- fsutil.py ------------------------------------------------------------------------------------

def png(w, h):
    raw = b"".join(b"\x00" + b"\x00" * w for _ in range(h))
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 0, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def jpeg(w, h, app_len=3000):
    app = b"\xff\xe1" + struct.pack(">H", app_len + 2) + b"\x00" * app_len
    sof = b"\xff\xc2" + struct.pack(">HBHHB", 11, 8, h, w, 1) + b"\x01\x11\x00"
    return b"\xff\xd8" + app + sof + b"\xff\xd9"


def webp(kind, w, h):
    if kind == "VP8 ":
        data = b"\x00\x00\x00\x9d\x01\x2a" + struct.pack("<HH", w, h)
    elif kind == "VP8L":
        v = (w - 1) | ((h - 1) << 14)
        data = b"\x2f" + struct.pack("<I", v)
    else:
        data = b"\x10\x00\x00\x00" + (w - 1).to_bytes(3, "little") + (h - 1).to_bytes(3, "little")
    body = b"WEBP" + kind.encode() + struct.pack("<I", len(data)) + data
    return b"RIFF" + struct.pack("<I", len(body)) + body


def avif(w, h):
    def box(t, d):
        return struct.pack(">I", 8 + len(d)) + t + d
    ispe = lambda a, b: box(b"ispe", b"\x00\x00\x00\x00" + struct.pack(">II", a, b))  # noqa: E731
    meta = box(b"meta", b"\x00\x00\x00\x00" + box(b"hdlr", b"\x00" * 24)
               + box(b"iprp", box(b"ipco", ispe(64, 48) + ispe(w, h))))
    return box(b"ftyp", b"avif\x00\x00\x00\x00avifmif1") + meta


@check("fsutil: image-size on PNG/JPEG/GIF/WebP/AVIF/BMP/SVG")
def check_image_size():
    fs = load(os.path.join(SCRIPTS, "fsutil.py"), "wp2next_fsutil_img")
    tmp = tempfile.mkdtemp(prefix="wp2next-selftest-")
    try:
        cases = {
            "a.png": (png(123, 45), (123, 45)),
            "b.jpg": (jpeg(321, 77), (321, 77)),
            "c.gif": (b"GIF89a" + struct.pack("<HH", 17, 9) + b"\x00" * 20, (17, 9)),
            "d.webp": (webp("VP8 ", 640, 360), (640, 360)),
            "e.webp": (webp("VP8L", 99, 55), (99, 55)),
            "f.webp": (webp("VP8X", 1920, 1080), (1920, 1080)),
            "g.avif": (avif(800, 600), (800, 600)),
            "h.bmp": (b"BM" + b"\x00" * 16 + struct.pack("<ii", 31, -20) + b"\x00" * 30, (31, 20)),
            "i.svg": (b'<?xml version="1.0"?><svg xmlns="x" viewBox="0 0 24 12"/>', (24, 12)),
            "j.svg": (b'<svg width="200px" height="100" viewBox="0 0 2 1"/>', (200, 100)),
            "k.svg": (b'<svg width="80" viewBox="0 0 40 10"/>', (80, 20)),
            "l.svg": (b'<svg xmlns="x"/>', (300, 150)),
            "dir ü/ünï.png": (png(7, 3), (7, 3)),
        }
        for name, (data, _) in cases.items():
            p = os.path.join(tmp, *name.split("/"))
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "wb") as fh:
                fh.write(data)
        for name, (_, want) in cases.items():
            got = tuple(fs.image_size(os.path.join(tmp, *name.split("/"))))
            assert got == want, "%s: got %s, want %s" % (name, got, want)
        rc, out, err = py([os.path.join(SCRIPTS, "fsutil.py"), "image-size", "--json"]
                          + [os.path.join(tmp, *n.split("/")) for n in cases])
        assert rc == 0, u(err)
        assert len(json.loads(u(out))) == len(cases)
        with open(os.path.join(tmp, "x.txt"), "w", encoding="utf-8") as fh:
            fh.write("hello")
        rc, _, _ = py([os.path.join(SCRIPTS, "fsutil.py"), "image-size", os.path.join(tmp, "x.txt")])
        assert rc == 1, "unknown format should exit 1"
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


@check("fsutil: copy-tree include/exclude/prune and unchanged skip")
def check_copy_tree():
    fs = load(os.path.join(SCRIPTS, "fsutil.py"), "wp2next_fsutil_cp")
    tmp = tempfile.mkdtemp(prefix="wp2next-selftest-")
    try:
        src = os.path.join(tmp, "src")
        files = {"style.css": "a", "a/f.php": "b", "a/b/x.js": "c", "a/b/readme.txt": "d",
                 "node_modules/m/i.js": "e", "ünï/ü.css": "f"}
        for rel, text in files.items():
            p = os.path.join(src, *rel.split("/"))
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "w", encoding="utf-8") as fh:
                fh.write(text)
        os.makedirs(os.path.join(src, "empty"))
        dst = os.path.join(tmp, "dst")
        st = fs.copy_tree(src, dst, include=["*.css", "*.php", "*.js"], exclude=["node_modules"], prune_empty=True)
        got = sorted(os.path.relpath(os.path.join(r, f), dst).replace(os.sep, "/")
                     for r, _, fs_ in os.walk(dst) for f in fs_)
        assert got == ["a/b/x.js", "a/f.php", "style.css", "ünï/ü.css"], got
        assert not os.path.exists(os.path.join(dst, "empty")), "--prune-empty created an empty folder"
        assert st["copied"] == 4
        st = fs.copy_tree(src, dst, include=["*.css", "*.php", "*.js"], exclude=["node_modules"], prune_empty=True)
        assert st["copied"] == 0 and st["unchanged"] == 4, st
        full = os.path.join(tmp, "full")
        fs.copy_tree(src, full, exclude=["a/b"])
        assert os.path.isdir(os.path.join(full, "empty")) and not os.path.exists(os.path.join(full, "a", "b"))
        rc, out, err = py([os.path.join(SCRIPTS, "fsutil.py"), "copy-tree", src, os.path.join(tmp, "cli")])
        assert rc == 0 and b"copied 6 files" in out, u(out) + u(err)
        # a leading ~ is expanded (PowerShell and quoted bash arguments pass it through literally)
        env = child_env(HOME=tmp, USERPROFILE=tmp)
        rc, out, err = py([os.path.join(SCRIPTS, "fsutil.py"), "copy-tree", "~/src", "~/tilde"], env)
        assert rc == 0 and os.path.isfile(os.path.join(tmp, "tilde", "style.css")), u(out) + u(err)
        # an unreadable folder is reported (and --strict fails), not skipped silently
        if not IS_WIN and hasattr(os, "geteuid") and os.geteuid() != 0:
            locked = os.path.join(src, "locked")
            os.makedirs(locked)
            with open(os.path.join(locked, "x.css"), "w", encoding="utf-8") as fh:
                fh.write("x")
            os.chmod(locked, 0)
            try:
                with contextlib.redirect_stderr(io.StringIO()):
                    st = fs.copy_tree(src, os.path.join(tmp, "lk"))
                assert st["errors"] == 1, st
                rc, _, err = py([os.path.join(SCRIPTS, "fsutil.py"), "copy-tree", src, os.path.join(tmp, "lk2"), "--strict"])
                assert rc == 1 and b"cannot read" in err, u(err)
            finally:
                os.chmod(locked, 0o755)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


@check("fsutil: replace keeps CRLF and BOM; --regex; --require")
def check_replace():
    f = os.path.join(SCRIPTS, "fsutil.py")
    tmp = tempfile.mkdtemp(prefix="wp2next-selftest-")
    try:
        a = os.path.join(tmp, "a.ts")
        b = os.path.join(tmp, "sub", "b.ts")
        os.makedirs(os.path.dirname(b))
        with open(a, "wb") as fh:
            fh.write(b"import x from \"@ref/ui\";\r\nconst y = '@ref/web';\r\n")
        with open(b, "wb") as fh:
            fh.write("\ufeff// ünï @ref/x\n".encode("utf-8"))
        os.makedirs(os.path.join(tmp, "node_modules"))
        nm = os.path.join(tmp, "node_modules", "c.ts")
        with open(nm, "w", encoding="utf-8") as fh:
            fh.write("@ref/")
        rc, out, err = py([f, "replace", tmp, "@ref/", "@abc/", "--glob", "*.ts"])
        assert rc == 0, u(err)
        with open(a, "rb") as fh:
            assert fh.read() == b"import x from \"@abc/ui\";\r\nconst y = '@abc/web';\r\n", "CRLF file changed shape"
        with open(b, "rb") as fh:
            assert fh.read() == "\ufeff// ünï @abc/x\n".encode("utf-8"), "BOM/UTF-8 file changed shape"
        with open(nm, encoding="utf-8") as fh:
            assert fh.read() == "@ref/", "node_modules was edited"
        rc, _, _ = py([f, "replace", a, r"@abc/(\w+)", r"@q/\1", "--regex"])
        with open(a, "rb") as fh:
            assert b"@q/ui" in fh.read()
        rc, _, _ = py([f, "replace", tmp, "no-such-text", "x", "--require"])
        assert rc == 1, "--require should exit 1 when nothing matched"
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


@check("fsutil: random-hex and which")
def check_misc_fsutil():
    f = os.path.join(SCRIPTS, "fsutil.py")
    rc, out, _ = py([f, "random-hex"])
    h = u(out).strip()
    assert rc == 0 and len(h) == 64 and int(h, 16) >= 0, "random-hex 32 -> %r" % h
    rc, out, _ = py([f, "random-hex", "8"])
    assert len(u(out).strip()) == 16
    rc, out, _ = py([f, "which", os.path.basename(sys.executable)])
    rc2, _, _ = py([f, "which", "wp2next-no-such-tool"])
    assert rc2 == 1, "missing tool should exit 1"
    fs = load(f, "wp2next_fsutil_w")
    if IS_WIN:
        assert fs.long_path("C:\\" + "a" * 300).startswith("\\\\?\\")


# --- export-wp.py ---------------------------------------------------------------------------------

@check("export-wp: argument parsing and Local site lookup")
def check_export_parse():
    ew = load(os.path.join(REFS, "export-wp.py"), "wp2next_export_wp")
    a = ew.build_parser().parse_args(["--site", "x", "--port", "10011", "--post-types", "page,post"])
    assert a.port == 10011 and a.site == "x" and a.post_types == "page,post"
    sites = {
        "abc": {"name": "Client Site", "path": "~/Local Sites/client-site",
                "services": {"mysql": {"name": "mysql", "version": "8.0.35+4", "role": "db", "ports": {"MYSQL": [10011]}}},
                "mysql": {"database": "local", "user": "root", "password": "root"}},
        "def": {"name": "acme", "path": "C:\\Users\\me\\Local Sites\\acme",
                "services": {"mariadb": {"name": "mariadb", "version": "10.6", "ports": {"MYSQL": ["10022"]}}}},
    }
    hit = ew.find_local_site(sites, ew.Path(os.path.expanduser("~/Local Sites/client-site")))
    assert hit and hit[0] == "abc", "lookup by folder failed"
    assert ew.find_local_site(sites, None, "ACME")[0] == "def", "lookup by name failed"
    assert ew.find_local_site(sites, ew.Path("/nowhere/acme"))[0] == "def", "lookup by folder name failed"
    assert ew.site_mysql_port(sites["abc"]) == 10011 and ew.site_mysql_port(sites["def"]) == 10022
    assert ew.site_db_service(sites["abc"]) == ("mysql", "8.0.35+4")
    m, s = ew.mysql_from_envrc('export MYSQL_HOME="/x/run/abc/conf/mysql"\nexport PATH="/nope/mysql-8/bin:$PATH"\n')
    assert m is None and s.replace(os.sep, "/") == "/x/run/abc/mysql/mysqld.sock", (m, s)
    c = ew.Conn(port=10011)
    args = c.args()
    assert "--protocol=TCP" in args and "--port=10011" in args and "--default-character-set=utf8mb4" in args
    assert "--protocol=SOCKET" in ew.Conn(socket="/x.sock").args()
    assert ew.READ_ONLY.match("  select 1") and ew.READ_ONLY.match("SHOW TABLES")
    assert not ew.READ_ONLY.match("DELETE FROM wp_posts") and not ew.READ_ONLY.match("UPDATE x SET y=1")
    forms = ew.parse_elementor_forms([{"postId": 1, "postType": "page", "title": "C", "data": json.dumps(
        [{"elements": [{"widgetType": "form", "id": "w1", "settings": {"form_name": "Contact",
                                                                          "form_fields": [{"custom_id": "email", "field_type": "email"}]}}]}])}])
    assert forms and forms[0]["form_name"] == "Contact" and forms[0]["email_to"] is None
    wf = ew.parse_wpforms([{"id": 5, "title": "T", "status": "publish", "content": json.dumps(
        {"settings": {"form_title": "Quote", "notifications": {"1": {"email": "{admin_email}", "subject": "New"}}},
         "fields": {"0": {"id": "0", "type": "email", "label": "Email"}}})}])
    assert wf[0]["title"] == "Quote" and wf[0]["notifications"][0]["subject"] == "New"


@check("export-wp: SQL on stdin (no command-line limit), WSL path mapping")
def check_export_stdin_wsl():
    ew = load(os.path.join(REFS, "export-wp.py"), "wp2next_export_wp3")
    tmp = tempfile.mkdtemp(prefix="wp2next-selftest-")
    try:
        # a long query (Windows caps a command line at 32,767 characters) must reach mysql intact
        sql = "SELECT 1 FROM wp_posts WHERE ID IN (%s)" % ",".join(str(100000 + i) for i in range(6000))
        assert len(sql) > 40000
        if not IS_WIN:
            fake = os.path.join(tmp, "mysql")
            with open(fake, "w", encoding="utf-8") as fh:
                fh.write("#!%s\nimport sys\nd = sys.stdin.read()\n"
                         "print(len(d), 'café' in d, '-e' in sys.argv)\n" % sys.executable)
            os.chmod(fake, 0o755)
            out = ew.run_mysql(fake, ew.Conn(port=1), sql + " AND post_title LIKE '%café%'")
            n, cafe, dash_e = out.split()
            assert int(n) > 40000 and cafe == "True" and dash_e == "False", out
        try:
            ew.run_mysql(os.path.join(tmp, "no-such-mysql"), ew.Conn(port=1), "SELECT 1")
            raise AssertionError("missing client did not raise")
        except SystemExit as e:
            assert "--mysql" in str(e), str(e)
        # WSL: sites.json holds C:\\ paths; the folder given is /mnt/c/...
        assert ew.win_to_wsl("C:\\Users\\Me\\Local Sites\\acme") == "/mnt/c/Users/Me/Local Sites/acme"
        assert ew.win_to_wsl("/home/me/x") == "/home/me/x"
        saved = ew.IS_WSL
        ew.IS_WSL = True
        try:
            sites = {"s1": {"name": "Pretty Name", "path": "C:\\Users\\Me\\Local Sites\\acme"}}
            hit = ew.find_local_site(sites, ew.Path("/mnt/c/Users/me/Local Sites/acme"))
            assert hit and hit[0] == "s1", "WSL path match failed"
        finally:
            ew.IS_WSL = saved
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


@check("export-wp: socket vs TCP choice (fake Local data folder, no database)")
def check_export_connect():
    ew = load(os.path.join(REFS, "export-wp.py"), "wp2next_export_wp2")
    tmp = tempfile.mkdtemp(prefix="wp2next-selftest-")
    servers = []
    try:
        data = ew.Path(tmp, "Local")
        site = ew.Path(tmp, "Local Sites", "client-site")
        (site / "app" / "public").mkdir(parents=True)
        exe = "mysql.exe" if IS_WIN else "mysql"
        bindir = data / "lightning-services" / "mysql-8.0.35+4" / "bin" / ("win64" if IS_WIN else "darwin-arm64") / "bin"
        bindir.mkdir(parents=True)
        (bindir / exe).write_text("", encoding="utf-8")
        tcp = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        tcp.bind(("127.0.0.1", 0))
        tcp.listen(5)
        servers.append(tcp)
        port = tcp.getsockname()[1]
        sites = {"sid1": {"name": "client-site", "path": str(site),
                          "services": {"mysql": {"name": "mysql", "version": "8.0.35+4", "role": "db",
                                                 "ports": {"MYSQL": [port]}}},
                          "mysql": {"database": "local", "user": "root", "password": "root"}}}
        data.mkdir(exist_ok=True)
        (data / "sites.json").write_text(json.dumps(sites), encoding="utf-8")
        # 1) no socket: TCP on the port from sites.json, bundled client found
        m, c = ew.connect(site=site, data_dir=data)
        assert c.port == port and not c.socket, "expected TCP %d, got %s" % (port, c.describe())
        assert m.endswith(exe) and "lightning-services" in m, m
        # 2) by code (Local site name), no folder given
        m, c = ew.connect(code="client-site", data_dir=data)
        assert c.port == port
        # 3) a live socket wins on macOS/Linux; a stale socket file is ignored
        if hasattr(socket, "AF_UNIX") and not IS_WIN:
            sdir = ew.Path(tempfile.mkdtemp(prefix="w2n"))   # short path: AF_UNIX paths max ~100 chars
            servers.append(sdir)
            run_sock = data / "run" / "sid1" / "mysql"
            run_sock.mkdir(parents=True)
            stale = run_sock / "mysqld.sock"
            stale.write_text("", encoding="utf-8")
            m, c = ew.connect(site=site, data_dir=data)
            assert not c.socket, "a stale socket file was used"
            live = str(sdir / "m.sock")
            us = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
            us.bind(live)
            us.listen(5)
            servers.append(us)
            (site / "app" / ".envrc").write_text(
                'export MYSQL_HOME="%s/conf/mysql"\nexport PATH="%s:$PATH"\n' % (sdir, bindir), encoding="utf-8")
            os.makedirs(str(sdir / "mysql"), exist_ok=True)
            os.symlink(live, str(sdir / "mysql" / "mysqld.sock"))
            m, c = ew.connect(site=site, data_dir=data)
            assert c.socket and c.socket.endswith("mysqld.sock"), "live socket not chosen: %s" % c.describe()
            # 4) Windows rules: never a socket, always TCP
            ew.IS_WIN = True
            m, c = ew.connect(site=site, data_dir=data, mysql="mysql.exe")
            assert c.port == port and not c.socket, "Windows must use TCP"
            ew.IS_WIN = IS_WIN
        # 5) explicit --port wins; nothing listening gives a clear message
        m, c = ew.connect(site=site, data_dir=data, port=3306, host="127.0.0.1", mysql="mysql")
        assert c.port == 3306
        for srv in [x for x in servers if isinstance(x, socket.socket)]:
            srv.close()
            servers.remove(srv)
        try:
            ew.connect(site=site, data_dir=data, mysql="mysql")
            raise AssertionError("connect succeeded with nothing listening")
        except SystemExit as e:
            assert "Start the site in Local" in str(e), str(e)
        try:
            ew.connect(site=ew.Path(tmp, "nowhere"), data_dir=data, mysql="mysql")
            raise AssertionError("connect succeeded for an unknown site")
        except SystemExit as e:
            assert "--port" in str(e)
    finally:
        for s in servers:
            if isinstance(s, socket.socket):
                s.close()
            else:
                shutil.rmtree(str(s), ignore_errors=True)
        shutil.rmtree(tmp, ignore_errors=True)


# --- gtm-container.py and scrub-check.py ----------------------------------------------------------

@check("gtm-container: writes JSON and README as UTF-8")
def check_gtm():
    g = os.path.join(REFS, "gtm-container.py")
    tmp = tempfile.mkdtemp(prefix="wp2next-selftest-")
    try:
        out = os.path.join(tmp, "analytics", "gtm-container.json")
        rc, so, se = py([g, "--gtm", "GTM-XXXXXXX", "--ga4", "G-XXXXXXXXXX", "--domain", "example.com", "--out", out])
        assert rc == 0, "exit %d: %s" % (rc, u(se)[-500:])
        with open(out, encoding="utf-8") as fh:
            json.load(fh)
        with open(os.path.join(tmp, "analytics", "README.md"), "rb") as fh:
            fh.read().decode("utf-8")
        so.decode("utf-8")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


@check("scrub-check: --self-test")
def check_scrub():
    rc, out, err = py([os.path.join(SCRIPTS, "scrub-check.py"), "--self-test"])
    assert rc == 0, (u(out) + u(err))[-600:]


@check("config: reads and writes UTF-8 config")
def check_config():
    tmp = tempfile.mkdtemp(prefix="wp2next-selftest-")
    try:
        env = child_env(WP2NEXT_CONFIG=os.path.join(tmp, "config.json"))
        cfgpy = os.path.join(SCRIPTS, "config.py")
        rc, out, err = py([cfgpy, "set", "profile.orgName", "Ünïcødé Studio →"], env, cwd=tmp)
        assert rc == 0, u(err)[-400:]
        rc, out, err = py([cfgpy, "get", "profile.orgName"], env, cwd=tmp)
        assert rc == 0 and u(out).strip().strip('"') == "Ünïcødé Studio →", "%r %s" % (u(out), u(err))
        rc, out, err = py([cfgpy, "get", "paths.localSitesDir", "--expand"], env, cwd=tmp)
        assert rc == 0 and not u(out).strip().strip('"').startswith("~"), "--expand left ~: %r" % u(out)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main(argv=None):
    global QUIET
    ap = argparse.ArgumentParser(prog="selftest.py", description=__doc__.split("\n\n")[0],
                                 formatter_class=argparse.RawDescriptionHelpFormatter, epilog=__doc__.split("\n\n", 1)[1])
    ap.add_argument("--quiet", action="store_true", help="print failures and the summary only")
    ap.add_argument("--keychain", action="store_true", help="macOS: also round-trip a throwaway keychain item")
    ap.add_argument("--next-env", metavar="DIR", help="also check @next/env (resolved from DIR) reads env-file back")
    a = ap.parse_args(argv)
    QUIET = a.quiet
    for s in (sys.stdout, sys.stderr):
        if hasattr(s, "reconfigure") and (s.encoding or "").lower().replace("-", "") != "utf8":
            try:
                s.reconfigure(errors="replace") if s.isatty() else s.reconfigure(encoding="utf-8", errors="replace")
            except (OSError, ValueError):
                pass
    if sys.version_info < (3, 9):
        report("FAIL", "python version", "Python %d.%d; wp2next needs 3.9+" % sys.version_info[:2])
    else:
        report("PASS", "python version", "%d.%d.%d at %s (stdout %s, utf8 mode %s)" % (
            sys.version_info[:3] + (sys.executable, sys.stdout.encoding, sys.flags.utf8_mode)))
    check_help()
    check_quoting()
    check_secrets_dotenv(a.next_env)
    check_secrets_windows_sim()
    if a.keychain:
        check_keychain()
    check_image_size()
    check_copy_tree()
    check_replace()
    check_misc_fsutil()
    check_export_parse()
    check_export_stdin_wsl()
    check_export_connect()
    check_gtm()
    check_scrub()
    check_config()
    n = {s: sum(1 for r in RESULTS if r[0] == s) for s in ("PASS", "FAIL", "SKIP")}
    print("selftest: %d passed, %d failed, %d skipped" % (n["PASS"], n["FAIL"], n["SKIP"]))
    return 1 if n["FAIL"] else 0


if __name__ == "__main__":
    sys.exit(main())
