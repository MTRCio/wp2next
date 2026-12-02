#!/usr/bin/env python3
"""wp2next file helpers that work the same on macOS, Linux and Windows. Python 3.9+, stdlib only.

They replace shell tools that differ between systems or are missing on Windows:

  fsutil.py copy-tree SRC DST [--include GLOB ...] [--exclude GLOB ...] [--prune-empty] [--dry-run]
      Copy a folder (replaces `rsync -a`). Files unchanged since the last copy (same size and
      modification time) are skipped. With --include, only files matching at least one include
      are copied; --exclude wins over --include and also skips whole folders. A pattern without
      "/" matches the file or folder name; with "/" it matches the path relative to SRC
      (always written with "/"). Matching is case-sensitive, like rsync.
      --prune-empty creates only folders that receive a file (rsync --prune-empty-dirs).
      Files or folders that can't be read are reported as warnings; --strict makes that exit 1.
      A leading ~ in any path argument is expanded (PowerShell and quoted arguments don't).
  fsutil.py replace PATH OLD NEW [--glob GLOB ...] [--regex] [--exclude-dir NAME ...] [--dry-run] [--require]
      Replace text in a file, or in every text file under a folder (replaces `sed -i`, which
      differs between macOS and Linux). Literal by default; --regex uses Python regular
      expressions (NEW may use \\1). --glob limits a folder run to matching file names.
      .git and node_modules are always skipped, as are binary, non-UTF-8 and >20 MB files. Line endings
      and a UTF-8 BOM are kept. --require exits 1 when nothing was replaced.
  fsutil.py image-size FILE [FILE ...] [--json]
      Print "WIDTH HEIGHT" (replaces macOS `sips`). Reads PNG, JPEG, GIF, WebP, AVIF/HEIC, BMP and
      SVG headers. With several files each line ends with a tab and the file name.
  fsutil.py random-hex [NBYTES]
      Print NBYTES (default 32) random bytes as hex (replaces `openssl rand -hex 32`).
  fsutil.py open PATH|URL
      Open a file or URL with the system's default app (also from WSL).
  fsutil.py which TOOL [TOOL ...]
      Print where each tool is (Windows: honors PATHEXT, so pnpm finds pnpm.cmd). Exit 1 if any
      is missing. Warns when the hit is the Microsoft Store "python" alias.

Exit codes: 0 ok, 1 failure or not found, 2 usage error.
"""

from __future__ import annotations

import argparse
import fnmatch
import json
import os
import re

import shutil
import struct
import subprocess
import sys
import tempfile

IS_WIN = os.name == "nt"
SKIP_DIRS = {".git", "node_modules"}
MAX_TEXT = 20 * 1024 * 1024   # replace skips files larger than this


def utf8_stdio():
    """Print UTF-8 when output is piped (Windows pipes default to the ANSI code page)."""
    for s in (sys.stdout, sys.stderr):
        enc = (getattr(s, "encoding", "") or "").lower().replace("-", "")
        if enc == "utf8" or not hasattr(s, "reconfigure"):
            continue
        try:
            if s.isatty():
                s.reconfigure(errors="replace")
            else:
                s.reconfigure(encoding="utf-8", errors="replace")
        except (OSError, ValueError):
            pass


def die(msg, code=1):
    print("fsutil.py: %s" % msg, file=sys.stderr)
    sys.exit(code)


def long_path(p):
    """Windows: let absolute paths longer than MAX_PATH work without the registry switch."""
    if not IS_WIN:
        return p
    a = os.path.abspath(p)
    if len(a) < 240 or a.startswith("\\\\?\\"):
        return p
    if a.startswith("\\\\"):
        return "\\\\?\\UNC\\" + a[2:]
    return "\\\\?\\" + a


# --- copy-tree ------------------------------------------------------------------------------------

def _matches(rel, name, patterns):
    for p in patterns:
        if "/" in p:
            if fnmatch.fnmatchcase(rel, p.strip("/")):
                return True
        elif fnmatch.fnmatchcase(name, p):
            return True
    return False


def copy_tree(src, dst, include=(), exclude=(), prune_empty=False, dry_run=False, log=None):
    """Copy SRC into DST. Returns a dict of counts. See the module docstring for the rules."""
    include, exclude = list(include or ()), list(exclude or ())
    if not os.path.isdir(src):
        raise FileNotFoundError("source folder not found: %s" % src)
    stats = {"copied": 0, "unchanged": 0, "skipped": 0, "bytes": 0, "dirs": 0, "errors": 0}
    seen = set()
    if not prune_empty and not dry_run:
        os.makedirs(long_path(dst), exist_ok=True)

    def unreadable(err):
        # a folder os.walk can't list (long path, permissions): say so instead of skipping silently
        print("fsutil.py: warning: cannot read %s: %s" % (getattr(err, "filename", "") or "?", err),
              file=sys.stderr)
        stats["skipped"] += 1
        stats["errors"] += 1

    walk_root = long_path(src)   # Windows: \\?\ prefix so folders past MAX_PATH are listed too
    for root, dirs, files in os.walk(walk_root, followlinks=True, onerror=unreadable):
        real = os.path.realpath(root)
        if real in seen:          # symlink loop
            dirs[:] = []
            continue
        seen.add(real)
        rel_root = os.path.relpath(root, walk_root)
        rel_root = "" if rel_root == "." else rel_root.replace(os.sep, "/")
        keep = []
        for d in sorted(dirs):
            rel = (rel_root + "/" + d) if rel_root else d
            if _matches(rel, d, exclude):
                continue
            keep.append(d)
            if not prune_empty:
                target = os.path.join(dst, *rel.split("/"))
                if not dry_run and not os.path.isdir(long_path(target)):
                    os.makedirs(long_path(target), exist_ok=True)
                    stats["dirs"] += 1
        dirs[:] = keep
        for f in sorted(files):
            rel = (rel_root + "/" + f) if rel_root else f
            if _matches(rel, f, exclude) or (include and not _matches(rel, f, include)):
                stats["skipped"] += 1
                continue
            s = os.path.join(root, f)
            t = os.path.join(dst, *rel.split("/"))
            try:
                st = os.stat(long_path(s))
            except OSError:
                print("fsutil.py: warning: skipped %s (broken link or unreadable)" % rel, file=sys.stderr)
                stats["skipped"] += 1
                stats["errors"] += 1
                continue
            try:
                tt = os.stat(long_path(t))
                if tt.st_size == st.st_size and int(tt.st_mtime) == int(st.st_mtime):
                    stats["unchanged"] += 1
                    continue
            except OSError:
                pass
            if log:
                log(rel)
            stats["copied"] += 1
            stats["bytes"] += st.st_size
            if dry_run:
                continue
            os.makedirs(long_path(os.path.dirname(t)), exist_ok=True)
            shutil.copy2(long_path(s), long_path(t))
    return stats


# --- replace --------------------------------------------------------------------------------------

def _text_files(path, globs, exclude_dirs):
    if os.path.isfile(path):
        yield path
        return
    for root, dirs, files in os.walk(path):
        dirs[:] = sorted(d for d in dirs if d not in exclude_dirs)
        for f in sorted(files):
            if globs and not any(fnmatch.fnmatchcase(f, g) for g in globs):
                continue
            yield os.path.join(root, f)


def replace_in(path, old, new, globs=(), regex=False, exclude_dirs=(), dry_run=False):
    """Replace OLD with NEW. Returns [(file, count)] for files that changed."""
    if not old:
        raise ValueError("OLD must not be empty")
    if not os.path.exists(path):
        raise FileNotFoundError("not found: %s" % path)
    pat = re.compile(old) if regex else None
    changed = []
    for f in _text_files(path, list(globs or ()), SKIP_DIRS | set(exclude_dirs or ())):
        try:
            if os.path.getsize(long_path(f)) > MAX_TEXT:
                continue
            with open(long_path(f), "rb") as fh:
                raw = fh.read(8192)
                if b"\x00" in raw:     # binary (images, fonts, archives): never touched
                    continue
                raw += fh.read()
        except OSError as e:
            print("fsutil.py: warning: cannot read %s: %s" % (f, e), file=sys.stderr)
            continue
        try:
            text = raw.decode("utf-8")   # a BOM stays as U+FEFF and is written back unchanged
        except UnicodeDecodeError:
            if os.path.isfile(path):
                print("fsutil.py: warning: %s is not UTF-8 text; left unchanged" % f, file=sys.stderr)
            continue
        if pat:
            out, n = pat.subn(new, text)
        else:
            n = text.count(old)
            out = text.replace(old, new)
        if not n or out == text:
            continue
        changed.append((f, n))
        if dry_run:
            continue
        d = os.path.dirname(os.path.abspath(f))
        fd, tmp = tempfile.mkstemp(prefix=".fsutil-", dir=d)
        try:
            with os.fdopen(fd, "wb") as fh:
                fh.write(out.encode("utf-8"))
            try:
                shutil.copymode(f, tmp)
            except OSError:
                pass
            os.replace(tmp, f)
        except BaseException:
            if os.path.exists(tmp):
                os.unlink(tmp)
            raise
    return changed


# --- image-size -----------------------------------------------------------------------------------

class ImageError(Exception):
    pass


def _svg_size(head):
    text = head.decode("utf-8", "replace")
    m = re.search(r"<svg\b[^>]*>", text, re.S | re.I)
    if not m:
        raise ImageError("no <svg> element in the first 64 KB")
    tag = m.group(0)

    def attr(name):
        a = re.search(r"""\s%s\s*=\s*["']([^"']*)["']""" % name, tag, re.I)
        return a.group(1).strip() if a else None

    def px(v):
        if v is None:
            return None
        n = re.fullmatch(r"([\d.]+)\s*(px)?", v)
        return float(n.group(1)) if n else None

    w, h = px(attr("width")), px(attr("height"))
    vb = attr("viewBox")
    if vb:
        parts = [p for p in re.split(r"[\s,]+", vb) if p]
        if len(parts) == 4:
            try:
                vw, vh = float(parts[2]), float(parts[3])
            except ValueError:
                vw = vh = None
            if vw and vh:
                if w and not h:
                    h = w * vh / vw
                elif h and not w:
                    w = h * vw / vh
                elif not w and not h:
                    w, h = vw, vh
    if not w or not h:
        return 300, 150   # the browser default size for an SVG with no size
    return int(round(w)), int(round(h))


def _jpeg_size(fh):
    fh.seek(2)
    while True:
        b = fh.read(1)
        while b and b != b"\xff":
            b = fh.read(1)
        while b == b"\xff":
            b = fh.read(1)
        if not b:
            raise ImageError("no JPEG frame header found")
        marker = b[0]
        if marker in (0x01,) or 0xD0 <= marker <= 0xD9:
            continue
        seg = fh.read(2)
        if len(seg) < 2:
            raise ImageError("truncated JPEG")
        length = struct.unpack(">H", seg)[0]
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            data = fh.read(5)
            if len(data) < 5:
                raise ImageError("truncated JPEG frame header")
            h, w = struct.unpack(">HH", data[1:5])
            return w, h
        fh.seek(length - 2, 1)


def _boxes(data, start, end):
    i = start
    while i + 8 <= end:
        size, typ = struct.unpack(">I4s", data[i:i + 8])
        hdr = 8
        if size == 1:
            if i + 16 > end:
                return
            size = struct.unpack(">Q", data[i + 8:i + 16])[0]
            hdr = 16
        elif size == 0:
            size = end - i
        if size < hdr:
            return
        yield typ, i + hdr, min(i + size, end)
        i += size


def _heif_size(data):
    best = None
    for typ, s, e in _boxes(data, 0, len(data)):
        if typ != b"meta":
            continue
        for t2, s2, e2 in _boxes(data, s + 4, e):          # meta is a full box
            if t2 != b"iprp":
                continue
            for t3, s3, e3 in _boxes(data, s2, e2):
                if t3 != b"ipco":
                    continue
                for t4, s4, e4 in _boxes(data, s3, e3):
                    if t4 == b"ispe" and e4 - s4 >= 12:
                        w, h = struct.unpack(">II", data[s4 + 4:s4 + 12])
                        if not best or w * h > best[0] * best[1]:
                            best = (w, h)
    if not best:
        raise ImageError("no image size (ispe) in the AVIF/HEIF header")
    return best


def image_size(path):
    """Return (width, height) in pixels. Raises ImageError for unknown or broken files."""
    with open(long_path(path), "rb") as fh:
        head = fh.read(65536)
        if head.startswith(b"\x89PNG\r\n\x1a\n") and len(head) >= 24:
            return struct.unpack(">II", head[16:24])
        if head[:6] in (b"GIF87a", b"GIF89a") and len(head) >= 10:
            return struct.unpack("<HH", head[6:10])
        if head.startswith(b"\xff\xd8"):
            return _jpeg_size(fh)
        if head[:4] == b"RIFF" and head[8:12] == b"WEBP" and len(head) >= 16:
            chunk = head[12:16]
            if len(head) < (25 if chunk == b"VP8L" else 30):
                raise ImageError("truncated WebP header")
            if chunk == b"VP8 ":
                w, h = struct.unpack("<HH", head[26:30])
                return w & 0x3FFF, h & 0x3FFF
            if chunk == b"VP8L":
                v = int.from_bytes(head[21:25], "little")
                return (v & 0x3FFF) + 1, ((v >> 14) & 0x3FFF) + 1
            if chunk == b"VP8X":
                return int.from_bytes(head[24:27], "little") + 1, int.from_bytes(head[27:30], "little") + 1
            raise ImageError("unknown WebP chunk %r" % chunk)
        if head[4:8] == b"ftyp":
            fh.seek(0)
            return _heif_size(fh.read(4 * 1024 * 1024))
        if head[:2] == b"BM" and len(head) >= 26:
            w, h = struct.unpack("<ii", head[18:26])
            return w, abs(h)
        lead = head.lstrip(b"\xef\xbb\xbf \t\r\n")
        if lead.startswith(b"<") and re.search(rb"<svg\b", head, re.I):
            return _svg_size(head)
    raise ImageError("unknown image format")


# --- open / which ---------------------------------------------------------------------------------

def is_wsl():
    if IS_WIN or not sys.platform.startswith("linux"):
        return False
    try:
        with open("/proc/version", encoding="utf-8", errors="replace") as fh:
            return "microsoft" in fh.read().lower()
    except OSError:
        return False


def open_target(target):
    url = re.match(r"^[A-Za-z][A-Za-z0-9+.-]+://", target) is not None
    if not url and not os.path.exists(target):
        raise FileNotFoundError("not found: %s" % target)
    if is_wsl():
        if shutil.which("wslview"):
            return subprocess.call(["wslview", target]) == 0
        arg = target
        if not url and shutil.which("wslpath"):
            arg = subprocess.run(["wslpath", "-w", os.path.abspath(target)], capture_output=True,
                                 text=True, encoding="utf-8").stdout.strip() or target
        subprocess.call(["explorer.exe", arg])   # explorer.exe returns 1 even on success
        return True
    if IS_WIN:
        os.startfile(target if url else os.path.abspath(target))  # noqa: S606 (Windows only)
        return True
    if sys.platform == "darwin":
        return subprocess.call(["open", target]) == 0
    if not url and shutil.which("xdg-open"):
        return subprocess.call(["xdg-open", target]) == 0
    import webbrowser
    import pathlib
    return webbrowser.open(target if url else pathlib.Path(os.path.abspath(target)).as_uri())


def _runs(p):
    try:
        return subprocess.run([p, "-c", "1"], capture_output=True, timeout=10).returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


def which(tool):
    p = shutil.which(tool)
    warn = None
    # WindowsApps holds both the Store "python" stub and the Python install manager's working
    # python.exe/py.exe aliases, so test by running (SKILL.md §1), not by location.
    if p and IS_WIN and "\\windowsapps\\" in p.lower() and tool.lower().startswith(("python", "py")) \
            and not _runs(p):
        warn = ("%s is the Microsoft Store alias, which only opens the Store. Use `py` (or turn the "
                "alias off in Settings > Apps > Advanced app settings > App execution aliases)." % p)
    return p, warn


# --- CLI ------------------------------------------------------------------------------------------

def main(argv=None):
    utf8_stdio()
    ap = argparse.ArgumentParser(prog="fsutil.py", description=__doc__.split("\n\n")[0],
                                 formatter_class=argparse.RawDescriptionHelpFormatter,
                                 epilog="Run `fsutil.py COMMAND --help` for details.")
    sub = ap.add_subparsers(dest="cmd", metavar="COMMAND")

    c = sub.add_parser("copy-tree", help="copy a folder (replaces rsync -a)")
    c.add_argument("src")
    c.add_argument("dst")
    c.add_argument("--include", action="append", default=[], metavar="GLOB")
    c.add_argument("--exclude", action="append", default=[], metavar="GLOB")
    c.add_argument("--prune-empty", action="store_true", help="only create folders that receive a file")
    c.add_argument("--dry-run", action="store_true", help="list what would be copied, copy nothing")
    c.add_argument("-v", "--verbose", action="store_true", help="print each copied file")
    c.add_argument("--strict", action="store_true", help="exit 1 if any file or folder could not be read")

    r = sub.add_parser("replace", help="replace text in a file or folder (replaces sed -i)")
    r.add_argument("path")
    r.add_argument("old")
    r.add_argument("new")
    r.add_argument("--glob", action="append", default=[], metavar="GLOB", help="only file names matching")
    r.add_argument("--regex", action="store_true", help="OLD is a Python regular expression")
    r.add_argument("--exclude-dir", action="append", default=[], metavar="NAME")
    r.add_argument("--dry-run", action="store_true", help="report, change nothing")
    r.add_argument("--require", action="store_true", help="exit 1 if nothing was replaced")

    i = sub.add_parser("image-size", help="print WIDTH HEIGHT of images (replaces sips)")
    i.add_argument("files", nargs="+", metavar="FILE")
    i.add_argument("--json", action="store_true", help='print {"FILE": [w, h]}')

    h = sub.add_parser("random-hex", help="random bytes as hex (replaces openssl rand -hex)")
    h.add_argument("nbytes", nargs="?", type=int, default=32)

    o = sub.add_parser("open", help="open a file or URL with the default app")
    o.add_argument("target")

    w = sub.add_parser("which", help="find tools on PATH (honors PATHEXT on Windows)")
    w.add_argument("tools", nargs="+", metavar="TOOL")

    a = ap.parse_args(argv)
    if not a.cmd:
        ap.print_help()
        return 2

    if a.cmd == "copy-tree":
        log = (lambda rel: print(("would copy " if a.dry_run else "") + rel)) if (a.verbose or a.dry_run) else None
        try:
            st = copy_tree(os.path.expanduser(a.src), os.path.expanduser(a.dst), a.include, a.exclude,
                           a.prune_empty, a.dry_run, log)
        except (OSError, shutil.Error) as e:
            die(str(e))
        print("%s %d files (%d bytes), %d unchanged, %d filtered out: %s -> %s" % (
            "would copy" if a.dry_run else "copied", st["copied"], st["bytes"], st["unchanged"],
            st["skipped"] - st["errors"], a.src, a.dst))
        if st["errors"]:
            print("fsutil.py: warning: %d file(s) or folder(s) could not be read; the copy is incomplete "
                  "(see the warnings above)." % st["errors"], file=sys.stderr)
            return 1 if a.strict else 0
        return 0

    if a.cmd == "replace":
        try:
            changed = replace_in(os.path.expanduser(a.path), a.old, a.new, a.glob, a.regex, a.exclude_dir,
                                 a.dry_run)
        except (OSError, ValueError, re.error) as e:
            die(str(e), 2 if isinstance(e, (ValueError, re.error)) else 1)
        for f, n in changed:
            print("%s: %d" % (f, n))
        total = sum(n for _, n in changed)
        print("%s %d replacement(s) in %d file(s)" % ("would make" if a.dry_run else "made", total, len(changed)))
        return 1 if (a.require and not total) else 0

    if a.cmd == "image-size":
        out, rc = {}, 0
        for f in a.files:
            try:
                out[f] = list(image_size(os.path.expanduser(f)))
            except (OSError, ImageError, struct.error) as e:
                print("fsutil.py: %s: %s" % (f, e), file=sys.stderr)
                rc = 1
        if a.json:
            print(json.dumps(out, ensure_ascii=False))
        else:
            for f, (wd, ht) in out.items():
                print("%d %d" % (wd, ht) + ("\t%s" % f if len(a.files) > 1 else ""))
        return rc

    if a.cmd == "random-hex":
        if not 1 <= a.nbytes <= 4096:
            die("NBYTES must be 1-4096", 2)
        print(os.urandom(a.nbytes).hex())
        return 0

    if a.cmd == "open":
        try:
            ok = open_target(a.target)
        except OSError as e:
            die(str(e))
        return 0 if ok else 1

    if a.cmd == "which":
        rc = 0
        for t in a.tools:
            p, warn = which(t)
            if p:
                print(p)
                if warn:
                    print("fsutil.py: warning: " + warn, file=sys.stderr)
            else:
                print("%s: not found" % t, file=sys.stderr)
                rc = 1
        return rc
    return 2


if __name__ == "__main__":
    sys.exit(main())
