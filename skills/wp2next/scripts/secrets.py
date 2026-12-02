#!/usr/bin/env python3
"""wp2next secrets: one interface over whichever secret store the user picked.

  secrets.py put KEY             value from stdin, or a hidden prompt on a terminal. NEVER as an argument.
  secrets.py has KEY             exit 0 if KEY is stored, 1 if not. Prints nothing.
  secrets.py list                key names only, one per line. Never values.
  secrets.py run -- CMD [ARG..]  run CMD with every project secret in its environment.
  secrets.py env-file PATH       write the secrets to a gitignored dotenv file for tools that need a file.
  secrets.py push-vercel [KEY..] copy keys (default: all) into the linked Vercel project's env, values never printed.
  secrets.py info                print backend, namespace and where values live. No values.

Works the same in PowerShell, cmd, Git Bash, zsh and bash (Python 3.9+, standard library only).
`secrets.sh` is a wrapper that runs this file, for older instructions.

Backend:   $WP2NEXT_SECRETS_BACKEND, else `config.py get secrets.backend`, else "dotenv".
Namespace: $WP2NEXT_SECRETS_NAMESPACE, else `config.py get secrets.namespace`, else "wp2next/{code}".
           "{code}" is replaced with `config.py get code` (or $WP2NEXT_CODE).
Backends:  1password keeper bitwarden doppler infisical keychain (macOS only) vercel dotenv.
Optional per-backend settings (env var, else config key):
  WP2NEXT_SECRETS_ACCOUNT        secrets.account        1password account (sign-in address or ID)
  WP2NEXT_SECRETS_VAULT          secrets.vault          1password vault for the item (default: op's default vault)
  WP2NEXT_SECRETS_ENVIRONMENT_ID secrets.environmentId  1password Environment ID (switches to Environments mode)
  WP2NEXT_SECRETS_PROJECT        secrets.project        bitwarden project ID, doppler project, infisical project ID
  WP2NEXT_SECRETS_CONFIG         secrets.config         doppler config (default dev)
  WP2NEXT_SECRETS_ENV            secrets.env            infisical environment slug (default dev)
  WP2NEXT_SECRETS_RECORD         secrets.record         keeper record UID
  WP2NEXT_DOTENV_STORE           (dotenv)               store file (default ~/.config/wp2next/secrets/<namespace>.env)
  WP2NEXT_VERCEL_ENVIRONMENTS    (vercel, push-vercel)  default "production preview development"
  WP2NEXT_VERCEL_SCOPE           vercel.team            vercel --scope

Piping a value in: `... | py secrets.py put KEY` (Windows) or `... | python3 secrets.py put KEY`.
Trailing newlines (LF or CRLF) and a leading UTF-8 BOM are dropped. Windows PowerShell 5.1 pipes
non-ASCII text as "?": use PowerShell 7, or the hidden prompt, for such values.

Agents: never print values. Do not cat .env files, do not echo $SECRET, do not pass values as arguments.
"""

from __future__ import annotations

import base64
import getpass
import json
import os
import re
import shlex
import shutil
import signal
import subprocess
import sys
import tempfile

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
SELF = os.path.abspath(__file__)
CONFIG_PY = os.path.join(SCRIPT_DIR, "config.py")
IS_WIN = os.name == "nt"
IS_MAC = sys.platform == "darwin"
KEY_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
BACKENDS = "1password keeper bitwarden doppler infisical keychain vercel dotenv"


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


def die(msg, code=2):
    print("secrets.py: %s" % msg, file=sys.stderr)
    sys.exit(code)


def warn(msg):
    print("secrets.py: warning: %s" % msg, file=sys.stderr)


def usage(full=False):
    paras = __doc__.strip("\n").split("\n\n")
    return "\n\n".join(paras if full else paras[:2]) + "\n"


# --- config ---------------------------------------------------------------------------------------

_cfg_cache = {}


def cfg(key):
    """One dotted key via config.py (project > user > default). "" when unset or config.py is absent."""
    if key in _cfg_cache:
        return _cfg_cache[key]
    val = ""
    if os.path.isfile(CONFIG_PY):
        env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8")
        try:
            r = subprocess.run([sys.executable, CONFIG_PY, "get", key], capture_output=True,
                               encoding="utf-8", errors="replace", env=env, timeout=60)
            if r.returncode == 0:
                s = r.stdout.strip()
                try:
                    v = json.loads(s)
                except ValueError:
                    v = s
                val = "" if v is None else (v if isinstance(v, str) else json.dumps(v))
        except (OSError, subprocess.SubprocessError):
            pass
    _cfg_cache[key] = val
    return val


def setting(envvar, key=None, default=""):
    return os.environ.get(envvar) or (cfg(key) if key else "") or default


def valid_key(k):
    if not KEY_RE.fullmatch(k or ""):
        die("invalid key name '%s' (letters, digits, _; not starting with a digit)." % k)


def os_user():
    for v in ("USER", "LOGNAME", "USERNAME"):
        if os.environ.get(v):
            return os.environ[v]
    try:
        return getpass.getuser()
    except Exception:  # noqa: BLE001
        die("cannot tell the current user name (set USER).")


def perm_note():
    return "mode 600" if not IS_WIN else "Windows: no mode 600; keep the folder private"


# --- running programs (Windows-safe) --------------------------------------------------------------

def git_bash():
    cands = [os.environ.get("CLAUDE_CODE_GIT_BASH_PATH", "")]
    for base in (os.environ.get("ProgramFiles", r"C:\Program Files"), os.environ.get("ProgramW6432", ""),
                 os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs")):
        if base:
            cands.append(os.path.join(base, "Git", "bin", "bash.exe"))
    for c in cands:
        if c and os.path.isfile(c):
            return c
    b = shutil.which("bash")
    if b and "system32" not in b.lower():   # System32\bash.exe is the WSL launcher, not Git Bash
        return b
    return None


def _has_shebang(p):
    try:
        with open(p, "rb") as fh:
            return fh.read(2) == b"#!"
    except OSError:
        return False


def resolve_program(argv, env=None):
    """argv with argv[0] replaced by what the OS can start: a full path (PATHEXT on Windows), or
    an interpreter plus the script for .py files and, on Windows, shell scripts."""
    name = argv[0]
    path_env = (env or os.environ).get("PATH")
    found = None
    if os.path.dirname(name):
        cands = [name]
        if IS_WIN and not os.path.splitext(name)[1]:
            cands += [name + e for e in os.environ.get("PATHEXT", ".COM;.EXE;.BAT;.CMD").split(";") if e]
        found = next((c for c in cands if os.path.isfile(c)), None)
    else:
        found = shutil.which(name, path=path_env)
    if not found:
        die("'%s' not found on PATH. Install it, or check PATH in the shell that runs this." % name, 127)
    ext = os.path.splitext(found)[1].lower()
    if IS_WIN and ext == ".cmd":
        direct = npm_shim_target(found, path_env)
        if direct:
            return direct + list(argv[1:])
    if ext == ".py" and (IS_WIN or not os.access(found, os.X_OK)):
        return [sys.executable, found] + list(argv[1:])
    if IS_WIN and (ext == ".sh" or (ext == "" and _has_shebang(found))):
        bash = git_bash()
        if not bash:
            die("%s is a shell script; Windows needs Git for Windows (Git Bash) to run it." % found, 127)
        return [bash, found] + list(argv[1:])
    return [found] + list(argv[1:])


_SHIM_JS = re.compile(r'"%~?dp0%?\\([^"%]+?\.(?:c|m)?js)"', re.I)


def npm_shim_target(shim, path_env=None):
    """For an npm/pnpm-generated .cmd shim (vercel.cmd, pnpm.cmd, ...), return [node, script.js] so
    the program starts without cmd.exe re-parsing its arguments (quotes, &, |, %, !). None when the
    file is not such a shim or the script or node can't be found."""
    try:
        with open(shim, "r", encoding="utf-8", errors="replace") as fh:
            text = fh.read(8192)
    except OSError:
        return None
    m = _SHIM_JS.search(text)
    if not m:
        return None
    base = os.path.dirname(os.path.abspath(shim))
    js = os.path.normpath(os.path.join(base, *re.split(r"[\\/]", m.group(1))))
    if not os.path.isfile(js):
        return None
    node = os.path.join(base, "node.exe")
    if not os.path.isfile(node):
        node = shutil.which("node", path=path_env)
    if not node:
        return None
    return [node, js]


CMD_META = set('&|<>^%!"\r\n')


def _check_batch(args):
    """cmd.exe re-parses the arguments of .cmd/.bat files; refuse ones it would misread."""
    if not IS_WIN or os.path.splitext(args[0])[1].lower() not in (".cmd", ".bat"):
        return
    bad = [a for a in args[1:] if CMD_META & set(a)]
    if bad:
        die("Windows starts %s through cmd.exe, which would misread one of the characters "
            "& | < > ^ %% ! \" in its arguments. Call the program's .exe directly (for example "
            "`node path\\to\\cli.js ...` instead of an npm shim), or move that argument into a file."
            % os.path.basename(args[0]))


def run_program(argv, env=None, replace=True):
    """Run argv with env and exit with its exit code. On macOS/Linux the process is replaced
    (exec) when replace=True; Windows has no real exec, so it waits for the child instead."""
    args = resolve_program(argv, env)
    env = dict(os.environ if env is None else env)
    sys.stdout.flush()
    sys.stderr.flush()
    if replace and not IS_WIN:
        try:
            os.execve(args[0], args, env)
        except OSError as e:
            die("cannot start %s: %s" % (args[0], e), 126)
    _check_batch(args)
    try:
        p = subprocess.Popen(args, env=env)
    except OSError as e:
        die("cannot start %s: %s" % (args[0], e), 126)
    old = None
    if IS_WIN:
        old = signal.signal(signal.SIGINT, signal.SIG_IGN)   # the child gets Ctrl+C; we wait for it
    try:
        while True:
            try:
                rc = p.wait()
                break
            except KeyboardInterrupt:
                continue
    finally:
        if old is not None:
            signal.signal(signal.SIGINT, old)
    return 128 - rc if rc < 0 else rc


def need(tool):
    p = shutil.which(tool)
    if not p:
        die("'%s' not found. Install it (see docs/guides/secrets.md) or change secrets.backend." % tool)
    return p


def call(argv, stdin_text=None, capture=True, check=False):
    """Run a backend CLI (resolved through PATHEXT). Returns CompletedProcess with text output."""
    args = resolve_program(argv)
    _check_batch(args)
    try:
        r = subprocess.run(args, input=stdin_text, capture_output=capture, encoding="utf-8",
                           errors="replace")
    except OSError as e:
        die("cannot start %s: %s" % (argv[0], e))
    if check and r.returncode != 0:
        die("%s failed (exit %d)." % (" ".join(argv[:3]), r.returncode))
    return r


_tmpdirs = []


def private_tmp():
    if not _tmpdirs:
        _tmpdirs.append(tempfile.mkdtemp(prefix="wp2next-secrets-"))   # mode 700 on POSIX
    return _tmpdirs[0]


def cleanup_tmp():
    while _tmpdirs:
        shutil.rmtree(_tmpdirs.pop(), ignore_errors=True)


# --- JSON key listing -----------------------------------------------------------------------------

def json_keys(text, skip=()):
    """Keys of a JSON document, never values. Accepts {"KEY": ...}, [{"key"|"name"|"label": ...}],
    {"envs"|"secrets"|"data": [...]}."""
    d = json.loads(text)
    if isinstance(d, dict):
        for k in ("envs", "secrets", "data"):
            if isinstance(d.get(k), list):
                d = d[k]
                break
    out = set()
    if isinstance(d, dict):
        out = set(d)
    elif isinstance(d, list):
        for e in d:
            if isinstance(e, dict):
                for f in ("key", "Key", "secretKey", "name", "label"):
                    if isinstance(e.get(f), str):
                        out.add(e[f])
                        break
    return sorted(k for k in out if k not in skip and not k.startswith("DOPPLER_"))


# --- dotenv format --------------------------------------------------------------------------------
# Values must read back exactly through @next/env (dotenv + dotenv-expand), Vite/Sanity CLI (same
# libraries) and this parser. Rules (format 2):
#   KEY=value          only [A-Za-z0-9_./:@+=,%~\-] (no $, no quotes, no spaces)
#   KEY='value'        no single quote, no CR; may span lines (real newlines); $ written as \$
#   KEY=`value`        has a single quote but no backtick, no CR; may span lines; $ written as \$
#   KEY="value"        has both quote kinds, no double quote; newline as \n, CR as \r; $ as \$
# dotenv turns every CR/CRLF into LF before parsing, so a raw CR never reads back: values with CR use
# double quotes. dotenv unescapes only \n and \r (double quotes), and dotenv-expand turns \$ into a
# literal $ and expands every other $NAME, so \" and \\ escapes are never used. A value that fits none
# of these is refused (use `secrets.py run` for it). Files without the format-2 header are read the
# old way. The header text is kept from secrets.sh so existing stores stay format 2.
HEADER = "# written by wp2next secrets.sh (format 2) - do not commit, do not print"
ENV_HEADER = "# keys from wp2next secrets.sh (secrets.sh env-file) - do not commit, do not print"
BARE = re.compile(r"[A-Za-z0-9_./:@+=,%~\\-]*")
B64 = "wp2next-b64:"
ENTRY = re.compile(r"^[ \t]*(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_]*)[ \t]*=[ \t]*"
                   r"('[^']*'|`[^`]*`|\"(?:\\.|[^\"\\])*\"|[^#\r\n]*)[ \t]*(?:#[^\r\n]*)?$", re.M)


class Unwritable(Exception):
    pass


def q(v, key="", store=False):
    if BARE.fullmatch(v) and not v.startswith(B64):
        return v
    e = v.replace("$", "\\$")
    if not v.endswith("\\"):
        if "\r" not in v:
            if "'" not in v:
                return "'" + e + "'"
            if "`" not in v:
                return "`" + e + "`"
        if '"' not in v and not re.search(r"\\[nr]", v):
            return '"' + e.replace("\n", "\\n").replace("\r", "\\r") + '"'
    if store:   # the private store must hold any value; only this parser reads it
        return B64 + base64.b64encode(v.encode("utf-8")).decode("ascii")
    raise Unwritable(key)


def read_text(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def write_text_private(path, text):
    old = os.umask(0o077)
    try:
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8", newline="") as fh:
            fh.write(text)
        try:
            os.chmod(tmp, 0o600)
        except OSError:
            pass
        os.replace(tmp, path)
    finally:
        os.umask(old)


def parse(path, v2=None):
    """Read a dotenv file. v2=None: format 2 when the file starts with the store header; True reads
    every quoted value the way @next/env does (used to check env-file output)."""
    out = {}
    if not os.path.exists(path):
        return out
    text = read_text(path)
    if v2 is None:
        v2 = text.startswith(HEADER)
    for m in ENTRY.finditer(text):
        k, v = m.group(1), m.group(2)
        if len(v) >= 2 and v[0] == v[-1] and v[0] in "'`\"":
            body = v[1:-1]
            if not v2:
                if v[0] == '"':
                    body = re.sub(r"\\(.)", lambda x: {"n": "\n", "r": "\r"}.get(x.group(1), x.group(1)), body)
            else:
                if v[0] == '"':
                    body = body.replace("\\n", "\n").replace("\\r", "\r")
                body = body.replace("\\$", "$")
            v = body
        else:
            v = v.strip()
            if v2 and v.startswith(B64):
                v = base64.b64decode(v[len(B64):]).decode("utf-8")
        out[k] = v
    return out


def write_store(path, d, store=False):
    lines, bad = [HEADER], []
    for k in sorted(d):
        try:
            lines.append(k + "=" + q(d[k], k, store))
        except Unwritable:
            bad.append(k)
    if bad:
        die("cannot write %s to a dotenv file: no quoting that @next/env reads back exactly fits the value "
            "(it has a single quote, a backtick and a double quote, or ends with a backslash). Not written; "
            "use `secrets.py run -- CMD` for it, or change the value." % ", ".join(bad), 1)
    write_text_private(path, "\n".join(lines) + "\n")


def update_file(path, upd):
    """env-file: replace only the given keys; every other line of an existing file is kept verbatim."""
    text = read_text(path) if os.path.exists(path) else ""
    parts, pos = [], 0
    for m in ENTRY.finditer(text):
        if m.group(1) in upd:
            parts.append(text[pos:m.start()])
            pos = m.end()
            if text[pos:pos + 1] == "\n":
                pos += 1
    parts.append(text[pos:])
    rest = "".join(parts)
    new, bad = [], []
    for k in sorted(upd):
        try:
            new.append(k + "=" + q(upd[k], k))
        except Unwritable:
            bad.append(k)
    if bad:
        print("secrets.py: not written to %s: %s (no dotenv quoting reads back exactly: the value has a single "
              "quote, a backtick and a double quote, or ends with a backslash). Use `secrets.py run -- CMD` "
              "for it." % (path, ", ".join(bad)), file=sys.stderr)
    if ENV_HEADER not in rest:
        rest = ENV_HEADER + "\n" + rest
    if rest and not rest.endswith("\n"):
        rest += "\n"
    write_text_private(path, rest + "\n".join(new) + ("\n" if new else ""))
    return len(new), bad


def check_ignored(path):
    """Refuse to write a secrets file that git would commit."""
    d = os.path.dirname(os.path.abspath(path))
    os.makedirs(d, exist_ok=True)
    if not shutil.which("git"):
        return
    r = subprocess.run(["git", "-C", d, "rev-parse", "--is-inside-work-tree"], capture_output=True)
    if r.returncode != 0:
        return
    r = subprocess.run(["git", "-C", d, "check-ignore", "-q", os.path.abspath(path)], capture_output=True)
    if r.returncode != 0:
        if os.environ.get("WP2NEXT_ALLOW_UNIGNORED") != "1":
            die("%s is not gitignored. Add it to .gitignore first (or set WP2NEXT_ALLOW_UNIGNORED=1)." % path)
        warn("%s is not gitignored (WP2NEXT_ALLOW_UNIGNORED=1)." % path)


# --- backends -------------------------------------------------------------------------------------

class Backend:
    name = ""
    in_process = False   # values() works without a runner

    def __init__(self, ns):
        self.ns = ns

    def put(self, key, value):
        raise NotImplementedError

    def has(self, key):
        return key in self.list()

    def list(self):
        raise NotImplementedError

    def run(self, argv):
        raise NotImplementedError

    def values(self, keys):
        raise NotImplementedError

    def info(self):
        return None


class Dotenv(Backend):
    """A private file outside the repo is the store; env-file copies it where tools want it."""
    name = "dotenv"
    in_process = True

    def store(self):
        if os.environ.get("WP2NEXT_DOTENV_STORE"):
            return os.path.expanduser(os.environ["WP2NEXT_DOTENV_STORE"])
        base = os.environ.get("XDG_CONFIG_HOME") or os.path.join(os.path.expanduser("~"), ".config")
        return os.path.join(base, "wp2next", "secrets", *(self.ns + ".env").split("/"))

    def put(self, key, value):
        f = self.store()
        os.makedirs(os.path.dirname(f), mode=0o700, exist_ok=True)
        d = parse(f)
        d[key] = value
        write_store(f, d, store=True)

    def list(self):
        return sorted(parse(self.store()))

    def values(self, keys):
        d = parse(self.store())
        return {k: d[k] for k in keys if k in d}

    def run(self, argv):
        env = dict(os.environ)
        env.update(parse(self.store()))
        return run_program(argv, env)

    def info(self):
        return "store:     %s" % self.store()


class Keychain(Backend):
    """macOS login keychain, one generic password per key, service "<namespace>/KEY"."""
    name = "keychain"
    in_process = True

    def __init__(self, ns):
        super().__init__(ns)
        if not IS_MAC:
            die("the keychain backend is macOS only. On Windows or Linux use dotenv or a password manager: "
                "config.py set secrets.backend dotenv (see docs/guides/secrets.md).")
        self.user = os_user()

    def svc(self, key):
        return "%s/%s" % (self.ns, key)

    def _get(self, key):
        r = subprocess.run(["security", "find-generic-password", "-a", self.user, "-s", self.svc(key), "-w"],
                           capture_output=True)
        if r.returncode != 0:
            return None
        raw = r.stdout.decode("utf-8", "replace")
        raw = raw[:-1] if raw.endswith("\n") else raw
        # `security -w` prints values that aren't printable ASCII as hex. A printable-ASCII value is never
        # shown as hex, so decode only when the result is something security would have hex-encoded.
        if re.fullmatch(r"(?:[0-9a-fA-F]{2})+", raw):
            try:
                dec = bytes.fromhex(raw).decode("utf-8")
                if not all(32 <= ord(c) < 127 for c in dec):
                    return dec
            except (ValueError, UnicodeDecodeError):
                pass
        return raw

    def put(self, key, value):
        need("security")
        if "\n" in value or "\r" in value:
            die("keychain backend cannot store values containing newlines.")
        esc = value.replace("\\", "\\\\").replace('"', '\\"')
        cmd = 'add-generic-password -U -a "%s" -s "%s" -l "%s" -w "%s"\n' % (
            self.user, self.svc(key), self.svc(key), esc)
        # The command goes to `security -i` on stdin, so the value never appears in argv or `ps`.
        r = subprocess.run(["security", "-i"], input=cmd.encode("utf-8"), capture_output=True)
        out = (r.stdout + r.stderr).decode("utf-8", "replace")
        # `security -i` exits 0 even when the command fails, so look for error text (never echoed: it
        # could quote the command line, which holds the value) ...
        if re.search(r"returned -|^security:|error|usage|denied|cancel", out, re.I | re.M):
            die("keychain write failed for %s (security reported an error; the old value, if any, is unchanged)." % key)
        # ... then read the item back and compare in memory.
        got = self._get(key)
        if got is None:
            die("keychain write failed for %s (item not found after writing)." % key)
        if got != value:
            die("keychain write for %s did not take effect (stored value differs). Unlock the keychain and retry." % key)

    def has(self, key):
        r = subprocess.run(["security", "find-generic-password", "-a", self.user, "-s", self.svc(key)],
                           capture_output=True)
        return r.returncode == 0

    def list(self):
        need("security")
        r = subprocess.run(["security", "dump-keychain"], capture_output=True)
        keys = set()
        pre = self.ns + "/"
        for line in r.stdout.decode("utf-8", "replace").splitlines():
            m = re.match(r'^\s*"svce"<blob>="(.*)"$', line)
            if m and m.group(1).startswith(pre):
                k = m.group(1)[len(pre):]
                if KEY_RE.fullmatch(k):
                    keys.add(k)
        return sorted(keys)

    def values(self, keys):
        out = {}
        for k in keys:
            v = self._get(k)
            if v is not None:
                out[k] = v
        return out

    def run(self, argv):
        env = dict(os.environ)
        env.update(self.values(self.list()))
        return run_program(argv, env)

    def info(self):
        return 'store:     login keychain, service "%s/<KEY>", account %s' % (self.ns, self.user)


class OnePassword(Backend):
    """Environments mode when an Environment ID is set (read via `op`, write via the 1Password MCP
    server), otherwise one item titled <namespace> with one concealed field per key."""
    name = "1password"

    def __init__(self, ns):
        super().__init__(ns)
        a = setting("WP2NEXT_SECRETS_ACCOUNT", "secrets.account")
        v = setting("WP2NEXT_SECRETS_VAULT", "secrets.vault")
        self.opa = ["--account", a] if a else []
        self.opv = ["--vault", v] if v else []
        self.env_id = setting("WP2NEXT_SECRETS_ENVIRONMENT_ID", "secrets.environmentId")

    def item_json(self):
        r = call(["op", "item", "get", self.ns] + self.opv + self.opa + ["--format", "json"])
        return r.stdout if r.returncode == 0 else None

    def put(self, key, value):
        need("op")
        if self.env_id:
            die("1Password Environments are written through the 1Password MCP server, not the CLI: call "
                "append_secrets for %s on Environment %s (value generated in the same script, never shown). "
                "See references/secrets.md." % (key, self.env_id))
        cur = self.item_json()
        mode = "edit" if cur else "create"
        item = json.loads(cur) if cur and cur.strip() else {"title": self.ns, "category": "SECURE_NOTE", "fields": []}
        for f in item.setdefault("fields", []):
            if f.get("label") == key and not f.get("section"):
                f["value"] = value
                f["type"] = "CONCEALED"
                break
        else:
            item["fields"].append({"label": key, "type": "CONCEALED", "value": value})
        tpl = os.path.join(private_tmp(), "tpl.json")
        with open(tpl, "w", encoding="utf-8") as fh:
            json.dump(item, fh)
        try:
            if mode == "edit":
                r = call(["op", "item", "edit", self.ns] + self.opv + self.opa + ["--template", tpl])
            else:
                r = call(["op", "item", "create"] + self.opv + self.opa + ["--template", tpl])
        finally:
            cleanup_tmp()
        if r.returncode != 0:
            die("op item %s failed for %s (exit %d). Is the CLI signed in (op signin)?" % (mode, key, r.returncode))

    def list(self):
        need("op")
        keys = set()
        if self.env_id:
            r = call(["op", "environment", "read", self.env_id] + self.opa)
            if r.returncode != 0:
                die("op environment read failed (exit %d)." % r.returncode)
            for line in r.stdout.splitlines():
                m = re.match(r"\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=", line)
                if m:
                    keys.add(m.group(1))
            return sorted(keys)
        raw = (self.item_json() or "").strip()
        item = json.loads(raw) if raw else {}
        for f in item.get("fields", []):
            label = f.get("label", "")
            if not f.get("section") and KEY_RE.fullmatch(label or "") and label != "notesPlain":
                keys.add(label)
        return sorted(keys)

    def run(self, argv):
        need("op")
        prog = resolve_program(argv)
        if self.env_id:
            return run_program(["op", "run", "--environment", self.env_id] + self.opa + ["--"] + prog)
        raw = self.item_json()
        if not raw:
            die("1Password item '%s' not found." % self.ns)
        item = json.loads(raw)
        v, i = item["vault"]["id"], item["id"]
        lines = []
        for f in item.get("fields", []):
            label = f.get("label", "")
            if not f.get("section") and KEY_RE.fullmatch(label or "") and label != "notesPlain":
                lines.append("%s=op://%s/%s/%s" % (label, v, i, label))
        tpl = os.path.join(private_tmp(), "run.env")
        with open(tpl, "w", encoding="utf-8", newline="\n") as fh:
            fh.write("\n".join(lines) + "\n")
        try:   # not exec: the reference file (references, not values) is removed afterwards
            return run_program(["op", "run", "--env-file", tpl] + self.opa + ["--"] + prog, replace=False)
        finally:
            cleanup_tmp()

    def info(self):
        if self.env_id:
            return "store:     1Password Environment %s" % self.env_id
        return 'store:     1Password item "%s"' % self.ns


class Keeper(Backend):
    """Keeper Secrets Manager `ksm`: one record (secrets.record UID), one custom field per key."""
    name = "keeper"

    def rec(self):
        r = setting("WP2NEXT_SECRETS_RECORD", "secrets.record")
        if not r:
            die("keeper backend needs secrets.record (record UID).")
        return r

    def put(self, key, value):
        need("ksm")
        rec = self.rec()
        warn("ksm only accepts values as arguments: other local processes can see it while it runs. "
             "Use a trusted machine.")
        r = call(["ksm", "secret", "update", "--uid", rec, "--custom-field", "%s=%s" % (key, value)])
        if r.returncode != 0:
            die("ksm secret update failed for %s (exit %d)." % (key, r.returncode))

    def list(self):
        need("ksm")
        r = call(["ksm", "secret", "get", "--uid", self.rec(), "--json"], check=True)
        d = json.loads(r.stdout)
        d = d[0] if isinstance(d, list) else d
        keys = set()
        for f in d.get("custom_fields", d.get("custom", [])) or []:
            label = f.get("label") or f.get("name") or ""
            if KEY_RE.fullmatch(label):
                keys.add(label)
        return sorted(keys)

    def run(self, argv):
        need("ksm")
        rec = self.rec()
        env = dict(os.environ)
        for k in self.list():
            env[k] = "keeper://%s/custom_field/%s" % (rec, k)
        return run_program(["ksm", "exec", "--"] + resolve_program(argv, env), env)


class Bitwarden(Backend):
    """Bitwarden Secrets Manager `bws` (BWS_ACCESS_TOKEN set): one project (secrets.project ID)."""
    name = "bitwarden"

    def proj(self):
        p = setting("WP2NEXT_SECRETS_PROJECT", "secrets.project")
        if not p:
            die("bitwarden backend needs secrets.project (Secrets Manager project ID).")
        return p

    def _secrets(self):
        r = call(["bws", "secret", "list", self.proj(), "--output", "json"], check=True)
        return json.loads(r.stdout)

    def put(self, key, value):
        need("bws")
        proj = self.proj()
        warn("bws only accepts values as arguments: other local processes can see it while it runs. "
             "Use a trusted machine.")
        sid = next((s["id"] for s in self._secrets() if s.get("key") == key), None)
        if sid:
            r = call(["bws", "secret", "edit", sid, "--value", value])
        else:
            r = call(["bws", "secret", "create", key, value, proj])
        if r.returncode != 0:
            die("bws failed for %s (exit %d)." % (key, r.returncode))

    def list(self):
        need("bws")
        r = call(["bws", "secret", "list", self.proj(), "--output", "json"], check=True)
        return json_keys(r.stdout)

    def run(self, argv):
        need("bws")
        prog = resolve_program(argv)
        # bws run takes one command string for its shell. UNVERIFIED which shell it uses on Windows.
        cmd = subprocess.list2cmdline(prog) if IS_WIN else shlex.join(prog)
        return run_program(["bws", "run", "--project-id", self.proj(), "--", cmd])


class Doppler(Backend):
    """project/config from secrets.project/secrets.config, else the directory's `doppler setup`."""
    name = "doppler"

    def args(self):
        a = []
        p = setting("WP2NEXT_SECRETS_PROJECT", "secrets.project")
        c = setting("WP2NEXT_SECRETS_CONFIG", "secrets.config")
        if p:
            a += ["--project", p]
        if c:
            a += ["--config", c]
        return a

    def put(self, key, value):
        need("doppler")
        r = call(["doppler", "secrets", "set", key] + self.args() + ["--silent"], stdin_text=value)
        if r.returncode != 0:
            die("doppler secrets set failed for %s (exit %d)." % (key, r.returncode))

    def list(self):
        need("doppler")
        r = call(["doppler", "secrets", "download", "--no-file", "--format", "json"] + self.args(), check=True)
        return json_keys(r.stdout)

    def run(self, argv):
        need("doppler")
        return run_program(["doppler", "run"] + self.args() + ["--"] + resolve_program(argv))


class Infisical(Backend):
    """environment secrets.env (default dev), project secrets.project or .infisical.yaml, path "/"."""
    name = "infisical"

    def args(self):
        a = ["--env=%s" % setting("WP2NEXT_SECRETS_ENV", "secrets.env", "dev")]
        p = setting("WP2NEXT_SECRETS_PROJECT", "secrets.project")
        if p:
            a.append("--projectId=%s" % p)
        return a

    def put(self, key, value):
        need("infisical")
        verb = "update" if self.has(key) else "create"
        f = os.path.join(private_tmp(), "value")
        try:
            with open(f, "w", encoding="utf-8", newline="") as fh:
                fh.write(value)
            # KEY=@file reads the value from a private temp file, so it never reaches argv.
            r = call(["infisical", "secrets-manager", "secrets", verb, "%s=@%s" % (key, f)] + self.args())
        finally:
            cleanup_tmp()
        if r.returncode != 0:
            die("infisical secrets %s failed for %s (exit %d)." % (verb, key, r.returncode))

    def list(self):
        need("infisical")
        r = call(["infisical", "export"] + self.args() + ["--format", "json"], check=True)
        return json_keys(r.stdout)

    def run(self, argv):
        need("infisical")
        return run_program(["infisical", "sm", "run"] + self.args() + ["--"] + resolve_program(argv))


def vercel_envs():
    return (os.environ.get("WP2NEXT_VERCEL_ENVIRONMENTS") or "production preview development").split()


def vercel_linked():
    if not (os.path.isfile(os.path.join(".vercel", "project.json")) or os.path.isfile(os.path.join(".vercel", "repo.json"))):
        die("not a Vercel-linked directory: run 'vercel link' here (or cd to the linked repo root) first.")


def vercel_scope():
    s = setting("WP2NEXT_VERCEL_SCOPE", "vercel.team")
    return ["--scope", s] if s else []


def vercel_add(key, value):
    """Secret type, except in development and for NEXT_PUBLIC_*. Value goes in on stdin."""
    need("vercel")
    vercel_linked()
    scope = vercel_scope()
    for e in vercel_envs():
        typ = "--no-sensitive" if (e == "development" or key.startswith("NEXT_PUBLIC_")) else "--sensitive"
        r = call(["vercel", "env", "add", key, "--environment", e, typ, "--force", "--yes"] + scope, stdin_text=value)
        if r.returncode != 0:
            die("vercel env add %s (%s) failed. Is the directory linked (vercel link) and the CLI logged in?" % (key, e))


class Vercel(Backend):
    """The linked project's env vars are the store (run from the directory holding .vercel/)."""
    name = "vercel"

    def put(self, key, value):
        vercel_add(key, value)

    def list(self):
        need("vercel")
        vercel_linked()
        r = call(["vercel", "env", "ls", "--json"] + vercel_scope())
        if r.returncode != 0:
            die("vercel env ls failed (exit %d)." % r.returncode)
        return json_keys(r.stdout)

    def run(self, argv):
        need("vercel")
        vercel_linked()
        return run_program(["vercel", "env", "run", "-e", "development"] + vercel_scope() + ["--"] + resolve_program(argv))

    def info(self):
        return "store:     linked Vercel project env (%s)" % " ".join(vercel_envs())


ALIASES = {
    "1password": OnePassword, "onepassword": OnePassword, "op": OnePassword,
    "keeper": Keeper, "ksm": Keeper,
    "bitwarden": Bitwarden, "bitwarden-sm": Bitwarden, "bws": Bitwarden,
    "doppler": Doppler, "infisical": Infisical, "keychain": Keychain, "vercel": Vercel, "dotenv": Dotenv,
}


def resolve(soft=False):
    """(backend name, namespace). With soft, a missing project code leaves the namespace empty."""
    backend = setting("WP2NEXT_SECRETS_BACKEND", "secrets.backend", "dotenv")
    ns = setting("WP2NEXT_SECRETS_NAMESPACE", "secrets.namespace", "wp2next/{code}")
    if "{code}" in ns:
        code = setting("WP2NEXT_CODE", "code")
        if not code:
            if soft:
                return backend, ""
            die("namespace '%s' needs the project code: set \"code\" in wp2next.json or WP2NEXT_CODE." % ns)
        ns = ns.replace("{code}", code)
    if backend not in ALIASES:
        die("unknown secrets.backend '%s' (%s)." % (backend, BACKENDS))
    return backend, ns


# --- verbs ----------------------------------------------------------------------------------------

def read_value(key):
    if sys.stdin is not None and sys.stdin.isatty():
        try:
            v = getpass.getpass("Value for %s (hidden): " % key, stream=sys.stderr)
        except (EOFError, KeyboardInterrupt):
            print("", file=sys.stderr)
            die("canceled; nothing stored.")
    else:
        raw = sys.stdin.buffer.read() if sys.stdin is not None else b""
        try:
            v = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            die("the value on stdin is not UTF-8 text; nothing stored. (Windows PowerShell 5.1: use PowerShell 7 "
                "or the hidden prompt.)")
        v = v.rstrip("\r\n")
    if not v:
        die("empty value for %s; nothing stored." % key)
    return v


def cmd_put(be, backend, ns, args):
    if len(args) != 1:
        die("usage: secrets.py put KEY   (value on stdin or at the hidden prompt; never as an argument)")
    valid_key(args[0])
    v = read_value(args[0])
    be.put(args[0], v)
    print("stored %s (%d chars) in %s:%s" % (args[0], len(v), backend, ns), file=sys.stderr)
    return 0


def cmd_env_file(be, backend, ns, args):
    if len(args) != 1:
        die("usage: secrets.py env-file PATH")
    path = args[0]
    check_ignored(path)
    keys = be.list()
    if not keys:
        die("no secrets stored under %s:%s." % (backend, ns))
    if be.in_process:
        return env_file_write(path, be.values(keys))
    # Resolve through `run` so every backend works the same way; keys travel as names, values via env.
    return be.run([sys.executable, SELF, "_env-file-inner", path] + keys)


def env_file_write(path, values):
    n, bad = update_file(path, values)
    print("wrote %d keys to %s (%s)" % (n, path, perm_note()), file=sys.stderr)
    return 1 if bad else 0


def cmd_push_vercel(be, backend, ns, args):
    if backend == "vercel":
        print("backend is vercel; nothing to push.", file=sys.stderr)
        return 0
    keys = list(args) or be.list()
    if not keys:
        die("no keys to push.")
    for k in keys:
        valid_key(k)
    if be.in_process:
        return push_vercel_values(keys, be.values(keys))
    return be.run([sys.executable, SELF, "_push-vercel-inner"] + keys)


def push_vercel_values(keys, values):
    for k in keys:
        if not values.get(k):
            print("skip %s (not set)" % k, file=sys.stderr)
            continue
        vercel_add(k, values[k])
        print("pushed %s to vercel (%s)" % (k, " ".join(vercel_envs())), file=sys.stderr)
    return 0


def main(argv=None):
    utf8_stdio()
    argv = list(sys.argv[1:] if argv is None else argv)
    verb = argv.pop(0) if argv else "help"
    if verb in ("help", "-h", "--help"):
        sys.stdout.write(usage(full=True))
        return 0
    if verb == "get":
        die("there is no 'get': use 'run -- CMD' so values stay out of the terminal and agent transcripts.")
    # Inner verbs run under a backend's runner: values arrive as environment variables.
    if verb == "_env-file-inner":
        path, keys = argv[0], argv[1:]
        return env_file_write(path, {k: os.environ[k] for k in keys if k in os.environ})
    if verb == "_push-vercel-inner":
        return push_vercel_values(argv, {k: os.environ.get(k, "") for k in argv})
    if verb not in ("put", "has", "list", "run", "env-file", "push-vercel", "info"):
        sys.stderr.write(usage())
        return 2

    backend, ns = resolve(soft=(verb == "info"))
    if verb == "info":
        if not ns:
            print("backend:   %s\nnamespace: (needs project code: run inside the project, or set WP2NEXT_CODE)" % backend)
            return 0
        print("backend:   %s\nnamespace: %s" % (backend, ns))
        if ALIASES[backend] is Keychain and not IS_MAC:
            print("store:     login keychain (macOS only: not available on this system)")
            return 0
        line = ALIASES[backend](ns).info()
        if line:
            print(line)
        return 0

    be = ALIASES[backend](ns)
    if verb == "put":
        return cmd_put(be, backend, ns, argv)
    if verb == "has":
        if len(argv) != 1:
            die("usage: secrets.py has KEY")
        valid_key(argv[0])
        return 0 if be.has(argv[0]) else 1
    if verb == "list":
        for k in be.list():
            print(k)
        return 0
    if verb == "run":
        if argv and argv[0] == "--":
            argv = argv[1:]
        if not argv:
            die("usage: secrets.py run -- CMD [ARGS...]")
        return be.run(argv)
    if verb == "env-file":
        return cmd_env_file(be, backend, ns, argv)
    if verb == "push-vercel":
        return cmd_push_vercel(be, backend, ns, argv)
    return 2


if __name__ == "__main__":
    try:
        sys.exit(main())
    finally:
        cleanup_tmp()
