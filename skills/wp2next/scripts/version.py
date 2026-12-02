#!/usr/bin/env python3
"""wp2next version helper (python3 standard library only, 3.9+).

Read-only. It never installs, updates or deletes anything; it reports facts that the
`update`, `changelog` and `uninstall` sub-commands act on.

Usage:
  version.py check      [--skill-dir DIR] [--offline] [--text]   installed + install method + latest (default)
  version.py installed  [--skill-dir DIR]                         installed version only
  version.py method     [--skill-dir DIR]                         install method only
  version.py latest     [--offline] [--timeout S]                 newest published version
  version.py locations  [--project-dir DIR]                       every wp2next copy this user has
  version.py compare A B                                          prints -1, 0 or 1 (A vs B)
  version.py changelog  [--latest] [--version V | --since V | --installed] [--json]
  version.py projects   [--dir DIR] [--depth N]                   wp2next.json files and their wp2next.version
  version.py release-check [--repo-root DIR]                      SKILL.md, plugin.json and CHANGELOG agree

Output is JSON (except `changelog` without --json, and --text). Exit 0 on success, even when the
latest version is unknown (look at "latest.error"); 1 for release-check failures; 2 for usage errors.

Environment:
  WP2NEXT_REPO     owner/repo to check (default MTRCio/wp2next)
  WP2NEXT_BRANCH   branch for raw files (default main)
  WP2NEXT_OFFLINE  1 = never touch the network (same as --offline)
"""

import argparse
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request

DEFAULT_REPO = "MTRCio/wp2next"
DEFAULT_BRANCH = "main"
SKILL_NAME = "wp2next"
USER_AGENT = "wp2next-version-check"
SEMVER_RE = re.compile(
    r"^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$"
)
CHANGELOG_HEAD_RE = re.compile(r"^## \[([^\]]+)\](?:\s*[-–—]\s*(.*))?\s*$")
TAG_RE = re.compile(r"^(?:wp2next--)?v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$")


# --------------------------------------------------------------------------------------
# Semver
# --------------------------------------------------------------------------------------
def parse_semver(v):
    if not isinstance(v, str):
        return None
    m = SEMVER_RE.match(v.strip())
    if not m:
        return None
    pre = m.group(4)
    pre_parts = []
    if pre:
        for p in pre.split("."):
            pre_parts.append((0, int(p), "") if p.isdigit() else (1, 0, p))
    return (int(m.group(1)), int(m.group(2)), int(m.group(3))), pre_parts


def compare(a, b):
    """-1 if a < b, 0 if equal, 1 if a > b. Raises ValueError on a non-semver input."""
    pa, pb = parse_semver(a), parse_semver(b)
    if pa is None or pb is None:
        raise ValueError("not a semantic version: %r" % (a if pa is None else b))
    if pa[0] != pb[0]:
        return -1 if pa[0] < pb[0] else 1
    # A release is newer than any of its pre-releases.
    if not pa[1] and not pb[1]:
        return 0
    if not pa[1]:
        return 1
    if not pb[1]:
        return -1
    for x, y in zip(pa[1], pb[1]):
        if x != y:
            return -1 if x < y else 1
    if len(pa[1]) == len(pb[1]):
        return 0
    return -1 if len(pa[1]) < len(pb[1]) else 1


def max_version(versions):
    best = None
    for v in versions:
        if parse_semver(v) is None:
            continue
        if best is None or compare(v, best) > 0:
            best = v
    return best


# --------------------------------------------------------------------------------------
# Local files
# --------------------------------------------------------------------------------------
def default_skill_dir():
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_text(path):
    try:
        with open(path, encoding="utf-8") as f:
            return f.read()
    except (OSError, UnicodeDecodeError):
        return None


def read_json(path):
    text = read_text(path)
    if text is None:
        return None
    try:
        return json.loads(text)
    except ValueError:
        return None


def frontmatter_version(skill_md_text):
    """metadata.version (or a top-level version) from SKILL.md YAML frontmatter. No YAML lib needed."""
    if not skill_md_text or not skill_md_text.startswith("---"):
        return None
    end = skill_md_text.find("\n---", 3)
    if end == -1:
        return None
    block = skill_md_text[3:end].splitlines()
    in_meta = False
    top_level = None
    for line in block:
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        indented = line[:1] in (" ", "\t")
        if not indented:
            in_meta = line.startswith("metadata:")
            m = re.match(r"^metadata:\s*\{(.*)\}\s*$", line)
            if m:
                mv = re.search(r"(?:^|,)\s*version\s*:\s*[\"']?([^\"',}]+)", m.group(1))
                if mv:
                    return mv.group(1).strip()
            m = re.match(r"^version:\s*[\"']?([^\"'#\s]+)", line)
            if m:
                top_level = m.group(1)
            continue
        if in_meta:
            m = re.match(r"^\s+version:\s*[\"']?([^\"'#\s]+)", line)
            if m:
                return m.group(1)
    return top_level


def plugin_json_path(real_skill_dir):
    # skills/wp2next -> repo or plugin root -> .claude-plugin/plugin.json
    return os.path.join(os.path.dirname(os.path.dirname(real_skill_dir)), ".claude-plugin", "plugin.json")


def installed_info(skill_dir):
    real = os.path.realpath(skill_dir)
    skill_md = os.path.join(real, "SKILL.md")
    text = read_text(skill_md)
    out = {
        "skillDir": os.path.abspath(skill_dir),
        "realPath": real,
        "symlink": os.path.islink(os.path.abspath(skill_dir).rstrip(os.sep)),
        "skillMdFound": text is not None,
        "version": None,
        "source": None,
        "skillMdVersion": None,
        "pluginJsonVersion": None,
        "mismatch": False,
        "notes": [],
    }
    if text is None:
        out["notes"].append("No SKILL.md in %s. Pass --skill-dir with the folder that holds SKILL.md." % real)
        return out
    sv = frontmatter_version(text)
    out["skillMdVersion"] = sv
    pj = read_json(plugin_json_path(real))
    pv = pj.get("version") if isinstance(pj, dict) else None
    out["pluginJsonVersion"] = pv
    if sv:
        out["version"], out["source"] = sv, "SKILL.md metadata.version"
    elif pv:
        out["version"], out["source"] = pv, ".claude-plugin/plugin.json version"
    if sv and pv and sv != pv:
        out["mismatch"] = True
        out["notes"].append(
            "SKILL.md says %s but plugin.json says %s. Claude Code plugin updates follow plugin.json." % (sv, pv))
    if not sv and not pv:
        out["notes"].append(
            "No version field. This is probably a 1.x copy (before versions were recorded). "
            "Treat it as older than every 2.x release.")
        out["legacy"] = True
    return out


# --------------------------------------------------------------------------------------
# Install method
# --------------------------------------------------------------------------------------
def home():
    return os.path.expanduser("~")


def plugin_cache_roots():
    roots = []
    env = os.environ.get("CLAUDE_CODE_PLUGIN_CACHE_DIR")
    if env:
        roots.append(os.path.realpath(os.path.expanduser(env)))
    roots.append(os.path.realpath(os.path.join(home(), ".claude", "plugins", "cache")))
    return roots


def skills_lock_paths():
    paths = []
    xdg_state = os.environ.get("XDG_STATE_HOME")
    if xdg_state:
        paths.append(os.path.join(xdg_state, "skills", ".skill-lock.json"))
    paths.append(os.path.join(home(), ".agents", ".skill-lock.json"))
    return paths


def lock_entry(lock_path, name=SKILL_NAME):
    data = read_json(lock_path)
    if not isinstance(data, dict):
        return None
    skills = data.get("skills", data)
    entry = skills.get(name) if isinstance(skills, dict) else None
    return entry if isinstance(entry, dict) else None


def git(args, cwd, timeout=10):
    try:
        r = subprocess.run(["git"] + args, cwd=cwd, capture_output=True, encoding="utf-8",
                           errors="replace", timeout=timeout,
                           env=dict(os.environ, GIT_TERMINAL_PROMPT="0"))
        return r.returncode, r.stdout.strip(), r.stderr.strip()
    except (OSError, subprocess.SubprocessError) as e:
        return 127, "", str(e)


def detect_method(skill_dir):
    real = os.path.realpath(skill_dir)
    parts = real.split(os.sep)
    res = {"method": "unknown", "scope": None, "evidence": [], "details": {}, "updateCommands": [],
           "afterUpdate": None}

    # 1. Claude Code plugin: <cache>/<marketplace>/<plugin>/<version>/skills/wp2next
    for root in plugin_cache_roots():
        if real.startswith(root + os.sep):
            rel = real[len(root) + 1:].split(os.sep)
            if len(rel) >= 5 and rel[-2:] == ["skills", SKILL_NAME]:
                mkt, plugin, ver = rel[0], rel[1], rel[2]
                res.update(method="plugin", scope="user")
                res["details"] = {"marketplace": mkt, "plugin": plugin, "cacheVersion": ver, "cacheRoot": root}
                res["evidence"].append("skill folder is inside the Claude Code plugin cache (%s)" % root)
                rec = read_json(os.path.join(home(), ".claude", "plugins", "installed_plugins.json"))
                key = "%s@%s" % (plugin, mkt)
                plugins = rec.get("plugins", rec) if isinstance(rec, dict) else {}
                entries = plugins.get(key) if isinstance(plugins, dict) else None
                if isinstance(entries, dict):
                    entries = [entries]
                if isinstance(entries, list) and entries:
                    scopes = sorted({e.get("scope") for e in entries if isinstance(e, dict) and e.get("scope")})
                    res["details"]["recordedVersion"] = entries[0].get("version")
                    res["details"]["scopes"] = scopes
                    if scopes:
                        res["scope"] = scopes[0] if len(scopes) == 1 else ",".join(scopes)
                    res["evidence"].append("installed_plugins.json has %s" % key)
                scope_flag = "" if res["scope"] in (None, "user") or "," in (res["scope"] or "") \
                    else " --scope %s" % res["scope"]
                res["updateCommands"] = [
                    "claude plugin marketplace update %s" % mkt,
                    "claude plugin update %s%s" % (key, scope_flag),
                ]
                res["afterUpdate"] = "Type /reload-plugins in Claude Code (or start a new session)."
                return res

    # 2. skills CLI (npx skills): real copy in */.agents/skills/wp2next plus a lock entry.
    if len(parts) >= 3 and parts[-3:-1] == [".agents", "skills"] and parts[-1] == SKILL_NAME:
        agents_parent = os.sep.join(parts[:-3]) or os.sep
        is_global = os.path.realpath(agents_parent) == os.path.realpath(home())
        if is_global:
            for lp in skills_lock_paths():
                entry = lock_entry(lp)
                if entry:
                    res.update(method="skills-cli", scope="global")
                    res["details"] = {"lockFile": lp, "source": entry.get("source"),
                                      "sourceUrl": entry.get("sourceUrl"), "updatedAt": entry.get("updatedAt")}
                    res["evidence"].append("%s has a %s entry" % (lp, SKILL_NAME))
                    res["updateCommands"] = ["npx skills update %s -g -y" % SKILL_NAME]
                    res["afterUpdate"] = "Nothing to do in most agents; in Claude Code type /reload-skills if needed."
                    return res
        else:
            lp = os.path.join(agents_parent, "skills-lock.json")
            entry = lock_entry(lp)
            if entry:
                res.update(method="skills-cli", scope="project")
                res["details"] = {"lockFile": lp, "projectDir": agents_parent, "source": entry.get("source"),
                                  "sourceUrl": entry.get("sourceUrl")}
                res["evidence"].append("%s has a %s entry" % (lp, SKILL_NAME))
                res["updateCommands"] = ["pnpm -C %s dlx skills update %s -p -y" % (shell_quote(agents_parent), SKILL_NAME)]
                res["afterUpdate"] = "Nothing to do in most agents; in Claude Code type /reload-skills if needed."
                return res
        res["evidence"].append("folder is in .agents/skills but no skills CLI lock entry names %s" % SKILL_NAME)

    # 3. git clone: <clone>/skills/wp2next with <clone> a git work tree.
    if parts[-2:] == ["skills", SKILL_NAME]:
        clone = os.path.dirname(os.path.dirname(real))
        code, top, _ = git(["rev-parse", "--show-toplevel"], clone)
        if code == 0 and os.path.realpath(top) == os.path.realpath(clone):
            res.update(method="git", scope=None)
            _, remote, _ = git(["remote", "get-url", "origin"], clone)
            _, branch, _ = git(["rev-parse", "--abbrev-ref", "HEAD"], clone)
            _, dirty, _ = git(["status", "--porcelain", "--untracked-files=no"], clone)
            res["details"] = {"clone": clone, "remote": remote or None, "branch": branch or None,
                              "localChanges": bool(dirty)}
            res["evidence"].append("%s is a git clone" % clone)
            if not remote:
                res["evidence"].append("the clone has no 'origin' remote (a development checkout?)")
            res["updateCommands"] = ["git -C %s pull --ff-only" % shell_quote(clone)] if remote else []
            if dirty:
                res["evidence"].append("the clone has local edits: 'git pull --ff-only' may refuse; never force it")
            res["afterUpdate"] = "Nothing to do; symlinks keep pointing at the clone. In Claude Code type /reload-skills if needed."
            return res

    # 4. A plain copy somewhere an agent reads skills from.
    if os.path.isfile(os.path.join(real, "SKILL.md")):
        res.update(method="copy")
        known = {
            os.path.join(home(), ".claude", "skills"): "Claude Code (user)",
            os.path.join(home(), ".agents", "skills"): "agents folder (Codex, Cursor and others)",
            os.path.join(home(), ".cursor", "skills"): "Cursor (user)",
            os.path.join(home(), ".codex", "skills"): "Codex skill-installer",
        }
        parent = os.path.dirname(os.path.abspath(skill_dir))
        where = known.get(parent) or known.get(os.path.dirname(real))
        res["details"] = {"folder": real, "readBy": where or "unknown agent folder"}
        res["evidence"].append("SKILL.md present, no plugin, skills CLI or git record: copied by hand")
        res["updateCommands"] = []
        res["afterUpdate"] = "Restart your agent or reload skills."
    return res


def shell_quote(s):
    if re.match(r"^[A-Za-z0-9_./~:@%+=-]+$", s):
        return s
    return "'" + s.replace("'", "'\\''") + "'"


# --------------------------------------------------------------------------------------
# Network
# --------------------------------------------------------------------------------------
def offline_requested(args):
    return bool(getattr(args, "offline", False)) or os.environ.get("WP2NEXT_OFFLINE") == "1"


def http_get(url, timeout):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:  # noqa: S310 (fixed https host)
        return r.read().decode("utf-8", "replace")


def raw_url(repo, branch, path):
    return "https://raw.githubusercontent.com/%s/%s/%s" % (repo, branch, path)


def explain_http_error(e):
    if isinstance(e, urllib.error.HTTPError):
        if e.code == 404:
            return "not found (HTTP 404): the repository is private or not published yet, or the file is not on that branch"
        if e.code in (403, 429):
            return "GitHub refused the request (HTTP %d, rate limit?)" % e.code
        return "HTTP %d" % e.code
    reason = getattr(e, "reason", e)
    return "could not reach GitHub (%s): offline, blocked by a proxy or sandbox, or DNS failed" % reason


def latest_info(args):
    repo = os.environ.get("WP2NEXT_REPO", DEFAULT_REPO)
    branch = os.environ.get("WP2NEXT_BRANCH", DEFAULT_BRANCH)
    out = {"version": None, "source": None, "repo": repo, "branch": branch, "attempts": [], "error": None}
    if offline_requested(args):
        out["error"] = "offline mode: latest version not checked"
        return out
    timeout = getattr(args, "timeout", 8) or 8
    url = raw_url(repo, branch, ".claude-plugin/plugin.json")
    try:
        data = json.loads(http_get(url, timeout))
        v = data.get("version") if isinstance(data, dict) else None
        if parse_semver(v or ""):
            out.update(version=v, source="raw plugin.json on %s" % branch)
            out["attempts"].append({"source": url, "ok": True})
            return out
        out["attempts"].append({"source": url, "ok": False, "error": "no valid version field"})
    except (urllib.error.URLError, OSError, ValueError) as e:
        msg = explain_http_error(e) if isinstance(e, (urllib.error.URLError, OSError)) else "invalid JSON"
        out["attempts"].append({"source": url, "ok": False, "error": msg})
    # Fallback: release tags (wp2next--vX.Y.Z from `claude plugin tag`, or vX.Y.Z).
    remote = "https://github.com/%s" % repo
    code, stdout, stderr = git(["ls-remote", "--tags", "--refs", remote], cwd=None, timeout=timeout + 7)
    if code == 0:
        tags = [line.rsplit("/", 1)[-1] for line in stdout.splitlines() if "/" in line]
        versions = [m.group(1) for m in (TAG_RE.match(t) for t in tags) if m]
        best = max_version(versions)
        if best:
            out.update(version=best, source="git tags")
            out["attempts"].append({"source": "git ls-remote " + remote, "ok": True})
            return out
        out["attempts"].append({"source": "git ls-remote " + remote, "ok": False,
                                "error": "no release tags (wp2next--vX.Y.Z or vX.Y.Z)"})
    else:
        low = (stderr or "").lower()
        if "not found" in low or "could not read username" in low or "authentication" in low:
            why = "repository not found or not public yet"
        elif code == 127:
            why = "git is not installed"
        elif "could not resolve host" in low or "unable to access" in low or "timed out" in low or not stderr:
            why = "could not reach GitHub (offline?)"
        else:
            why = stderr.splitlines()[-1][:200] if stderr else "git ls-remote failed"
        out["attempts"].append({"source": "git ls-remote " + remote, "ok": False, "error": why})
    errs = "; ".join(a["error"] for a in out["attempts"] if not a.get("ok"))
    out["error"] = "could not find the latest version of %s: %s" % (repo, errs)
    return out


# --------------------------------------------------------------------------------------
# Changelog
# --------------------------------------------------------------------------------------
def parse_changelog(text):
    entries = []
    cur = None
    for line in text.splitlines():
        m = CHANGELOG_HEAD_RE.match(line)
        if m:
            if cur:
                entries.append(cur)
            cur = {"version": m.group(1).strip(), "date": (m.group(2) or "").strip(), "lines": [line]}
            continue
        if line.startswith("[") and "]: http" in line:
            continue  # link reference definitions at the bottom
        if cur:
            cur["lines"].append(line)
    if cur:
        entries.append(cur)
    for e in entries:
        e["body"] = "\n".join(e.pop("lines")).rstrip() + "\n"
        e["hasMigrationNotes"] = "### Migration notes" in e["body"]
    return entries


def load_changelog(args):
    if getattr(args, "latest", False):
        if offline_requested(args):
            return None, "offline mode: cannot fetch the latest CHANGELOG", "remote"
        repo = os.environ.get("WP2NEXT_REPO", DEFAULT_REPO)
        branch = os.environ.get("WP2NEXT_BRANCH", DEFAULT_BRANCH)
        url = raw_url(repo, branch, "skills/%s/CHANGELOG.md" % SKILL_NAME)
        try:
            return http_get(url, getattr(args, "timeout", 8) or 8), None, url
        except (urllib.error.URLError, OSError) as e:
            return None, "could not fetch %s: %s" % (url, explain_http_error(e)), url
    path = os.path.join(os.path.realpath(args.skill_dir or default_skill_dir()), "CHANGELOG.md")
    text = read_text(path)
    if text is None:
        return None, "no CHANGELOG.md at %s" % path, path
    return text, None, path


def select_entries(entries, args, installed_version):
    released = [e for e in entries if parse_semver(e["version"])]
    if args.version:
        return [e for e in entries if e["version"].lstrip("v") == args.version.lstrip("v")]
    if args.since:
        if parse_semver(args.since) is None:
            raise ValueError("--since needs a version like 2.0.0, got %r" % args.since)
        return [e for e in released if compare(e["version"], args.since) > 0]
    if args.installed:
        if not installed_version:
            return []
        return [e for e in entries if e["version"] == installed_version]
    if args.all:
        return entries
    return released[:1]  # newest release


# --------------------------------------------------------------------------------------
# Locations and projects
# --------------------------------------------------------------------------------------
def candidate_dirs(project_dir):
    h = home()
    cands = [
        os.path.join(h, ".claude", "skills", SKILL_NAME),
        os.path.join(h, ".agents", "skills", SKILL_NAME),
        os.path.join(h, ".cursor", "skills", SKILL_NAME),
        os.path.join(h, ".codex", "skills", SKILL_NAME),
    ]
    codex_home = os.environ.get("CODEX_HOME")
    if codex_home:
        cands.append(os.path.join(os.path.expanduser(codex_home), "skills", SKILL_NAME))
    if project_dir:
        for sub in (".claude", ".agents", ".cursor"):
            cands.append(os.path.join(project_dir, sub, "skills", SKILL_NAME))
    for root in plugin_cache_roots():
        if os.path.isdir(root):
            for mkt in sorted(os.listdir(root)):
                pdir = os.path.join(root, mkt, SKILL_NAME)
                if os.path.isdir(pdir):
                    for ver in sorted(os.listdir(pdir)):
                        cands.append(os.path.join(pdir, ver, "skills", SKILL_NAME))
    seen, out = set(), []
    for c in cands:
        if c not in seen:
            seen.add(c)
            out.append(c)
    return out


def locations(args):
    found = []
    for d in candidate_dirs(os.path.abspath(args.project_dir) if args.project_dir else None):
        if not (os.path.lexists(d)):
            continue
        is_link = os.path.islink(d)
        entry = {"path": d, "symlink": is_link,
                 "linkTarget": os.readlink(d) if is_link else None,
                 "realPath": os.path.realpath(d),
                 "brokenLink": is_link and not os.path.exists(d)}
        if os.path.exists(d):
            inst = installed_info(d)
            meth = detect_method(d)
            entry.update(version=inst["version"], legacy=inst.get("legacy", False),
                         method=meth["method"], scope=meth["scope"])
            if meth["method"] == "plugin":
                entry["orphaned"] = os.path.exists(os.path.join(os.path.dirname(os.path.dirname(
                    os.path.realpath(d))), ".orphaned_at"))
        found.append(entry)
    return {"locations": found}


def projects(args):
    base = os.path.abspath(os.path.expanduser(args.dir))
    installed = installed_info(args.skill_dir or default_skill_dir()).get("version")
    out = {"dir": base, "installedVersion": installed, "projects": []}
    if not os.path.isdir(base):
        out["error"] = "no such folder: %s" % base
        return out
    skip = {"node_modules", ".git", ".next", ".vercel", "dist", "build", ".turbo"}
    base_depth = base.rstrip(os.sep).count(os.sep)
    for root, dirs, files in os.walk(base):
        dirs[:] = [d for d in dirs if d not in skip and not d.startswith(".")]
        if root.count(os.sep) - base_depth >= args.depth:
            dirs[:] = []
        if "wp2next.json" in files:
            p = os.path.join(root, "wp2next.json")
            data = read_json(p)
            v = None
            if isinstance(data, dict):
                w = data.get("wp2next")
                v = w.get("version") if isinstance(w, dict) else None
            row = {"file": p, "wp2nextVersion": v}
            if v is None:
                row["needsUpgrade"] = "unknown (no wp2next.version; built before 2.0.0 or never recorded)"
            elif installed and parse_semver(v) and parse_semver(installed):
                row["needsUpgrade"] = compare(v, installed) < 0
            out["projects"].append(row)
    return out


# --------------------------------------------------------------------------------------
# Release check
# --------------------------------------------------------------------------------------
def release_check(args):
    root = os.path.abspath(args.repo_root or os.path.dirname(os.path.dirname(default_skill_dir())))
    skill = os.path.join(root, "skills", SKILL_NAME)
    problems = []
    sv = frontmatter_version(read_text(os.path.join(skill, "SKILL.md")) or "")
    pj = read_json(os.path.join(root, ".claude-plugin", "plugin.json")) or {}
    pv = pj.get("version")
    mk = read_json(os.path.join(root, ".claude-plugin", "marketplace.json")) or {}
    mv = None
    for p in mk.get("plugins", []) if isinstance(mk, dict) else []:
        if isinstance(p, dict) and p.get("name") == SKILL_NAME:
            mv = p.get("version")
    cl_text = read_text(os.path.join(skill, "CHANGELOG.md"))
    entries = parse_changelog(cl_text) if cl_text else []
    released = [e for e in entries if parse_semver(e["version"])]
    top = released[0] if released else None
    if not sv:
        problems.append("SKILL.md has no metadata.version")
    if not pv:
        problems.append(".claude-plugin/plugin.json has no version")
    if sv and not parse_semver(sv):
        problems.append("SKILL.md version %r is not semver" % sv)
    if sv and pv and sv != pv:
        problems.append("SKILL.md (%s) and plugin.json (%s) differ" % (sv, pv))
    if mv and mv != pv:
        problems.append("marketplace.json entry version (%s) differs from plugin.json (%s)" % (mv, pv))
    if not cl_text:
        problems.append("skills/%s/CHANGELOG.md is missing" % SKILL_NAME)
    elif not top:
        problems.append("CHANGELOG.md has no released version heading (## [X.Y.Z] - YYYY-MM-DD)")
    else:
        if pv and top["version"] != pv:
            problems.append("newest CHANGELOG entry is %s but plugin.json is %s" % (top["version"], pv))
        if not top["hasMigrationNotes"]:
            problems.append("CHANGELOG %s has no '### Migration notes' section (write 'None.' if nothing changes)"
                            % top["version"])
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", top["date"] or ""):
            problems.append("CHANGELOG %s has no YYYY-MM-DD date" % top["version"])
        # Versions must go down the file.
        for a, b in zip(released, released[1:]):
            if compare(a["version"], b["version"]) <= 0:
                problems.append("CHANGELOG order: %s is listed above %s" % (a["version"], b["version"]))
    return {"repoRoot": root, "skillMd": sv, "pluginJson": pv, "marketplaceEntry": mv,
            "changelogTop": top["version"] if top else None,
            "tag": ("%s--v%s" % (SKILL_NAME, pv)) if pv else None,
            "ok": not problems, "problems": problems}


# --------------------------------------------------------------------------------------
# Commands
# --------------------------------------------------------------------------------------
def build_check(args):
    skill_dir = args.skill_dir or default_skill_dir()
    inst = installed_info(skill_dir)
    meth = detect_method(skill_dir)
    lat = latest_info(args)
    status, message = "unknown", None
    iv, lv = inst["version"], lat["version"]
    if lv and iv and parse_semver(iv):
        c = compare(iv, lv)
        status = "up-to-date" if c == 0 else ("update-available" if c < 0 else "ahead")
    elif lv and inst.get("legacy"):
        status = "update-available"
    if status == "up-to-date":
        message = "wp2next %s is the latest version." % iv
    elif status == "update-available":
        message = "wp2next %s is available (installed: %s)." % (lv, iv or "1.x, no version field")
    elif status == "ahead":
        message = "Installed %s is newer than the published %s (a development copy?)." % (iv, lv)
    else:
        message = "Installed: %s. Latest: unknown. %s" % (iv or "unknown", lat["error"] or "")
    if meth["method"] == "plugin" and status == "update-available" and inst["pluginJsonVersion"] == lv:
        message += " Note: the cached plugin already reports this version; reload plugins."
    return {"installed": inst, "install": meth, "latest": lat, "status": status, "message": message.strip()}


def text_report(r):
    i, m, l = r["installed"], r["install"], r["latest"]
    lines = [
        "wp2next installed: %s (%s)" % (i["version"] or "unknown", i["source"] or "no version field"),
        "folder: %s%s" % (i["realPath"], " (via symlink %s)" % i["skillDir"] if i["symlink"] else ""),
        "install method: %s%s" % (m["method"], " (%s)" % m["scope"] if m["scope"] else ""),
        "latest: %s%s" % (l["version"] or "unknown", " from %s" % l["source"] if l["source"] else ""),
        "status: %s" % r["status"],
        r["message"],
    ]
    for n in i["notes"]:
        lines.append("note: " + n)
    if m["updateCommands"] and r["status"] == "update-available":
        lines.append("update with:")
        lines += ["  " + c for c in m["updateCommands"]]
    return "\n".join(lines)


def emit(obj):
    print(json.dumps(obj, indent=2, ensure_ascii=False))


def _utf8_stdio():
    """Print UTF-8 when output is piped (Windows pipes default to the ANSI code page, which can't
    encode characters such as "\u2192" and would crash the script)."""
    for st in (sys.stdout, sys.stderr):
        enc = (getattr(st, "encoding", "") or "").lower().replace("-", "")
        if enc == "utf8" or not hasattr(st, "reconfigure"):
            continue
        try:
            if st.isatty():
                st.reconfigure(errors="replace")
            else:
                st.reconfigure(encoding="utf-8", errors="replace")
        except (OSError, ValueError):
            pass


def main(argv=None):
    _utf8_stdio()
    p = argparse.ArgumentParser(prog="version.py", description="wp2next version helper (read-only).")
    sub = p.add_subparsers(dest="cmd")

    def common(sp, net=False):
        sp.add_argument("--skill-dir", help="folder holding SKILL.md (default: this script's skill)")
        if net:
            sp.add_argument("--offline", action="store_true", help="do not use the network")
            sp.add_argument("--timeout", type=float, default=8, help="network timeout in seconds (default 8)")

    sp = sub.add_parser("check", help="installed + method + latest (default)")
    common(sp, net=True)
    sp.add_argument("--text", action="store_true", help="plain-text summary instead of JSON")
    common(sub.add_parser("installed", help="installed version"))
    common(sub.add_parser("method", help="install method"))
    common(sub.add_parser("latest", help="latest published version"), net=True)
    sp = sub.add_parser("locations", help="every wp2next copy for this user")
    sp.add_argument("--project-dir", help="also look in this project's .claude/.agents/.cursor skills folders")
    sp = sub.add_parser("compare", help="compare two versions: prints -1, 0 or 1")
    sp.add_argument("a")
    sp.add_argument("b")
    sp = sub.add_parser("changelog", help="print CHANGELOG entries")
    common(sp, net=True)
    sp.add_argument("--latest", action="store_true", help="read the CHANGELOG on GitHub main, not the installed one")
    g = sp.add_mutually_exclusive_group()
    g.add_argument("--version", help="one version's entry")
    g.add_argument("--since", help="every release newer than this version")
    g.add_argument("--installed", action="store_true", help="the installed version's entry")
    g.add_argument("--all", action="store_true", help="the whole file")
    sp.add_argument("--json", action="store_true")
    sp = sub.add_parser("projects", help="find wp2next.json files and their wp2next.version")
    common(sp)
    sp.add_argument("--dir", default="~/Sites", help="folder to search (default ~/Sites; use paths.reposDir)")
    sp.add_argument("--depth", type=int, default=3, help="folder depth (default 3)")
    sp = sub.add_parser("release-check", help="check versions agree before tagging a release")
    sp.add_argument("--repo-root", help="repo root (default: two levels above the skill folder)")

    argv = list(sys.argv[1:] if argv is None else argv)
    if not argv or (argv[0] not in sub.choices and argv[0] not in ("-h", "--help")):
        argv = ["check"] + argv
    args = p.parse_args(argv)

    if args.cmd == "check":
        r = build_check(args)
        print(text_report(r)) if args.text else emit(r)
        return 0
    if args.cmd == "installed":
        emit(installed_info(args.skill_dir or default_skill_dir()))
        return 0
    if args.cmd == "method":
        emit(detect_method(args.skill_dir or default_skill_dir()))
        return 0
    if args.cmd == "latest":
        emit(latest_info(args))
        return 0
    if args.cmd == "locations":
        emit(locations(args))
        return 0
    if args.cmd == "compare":
        try:
            print(compare(args.a, args.b))
        except ValueError as e:
            print("error: %s" % e, file=sys.stderr)
            return 2
        return 0
    if args.cmd == "changelog":
        text, err, src = load_changelog(args)
        if text is None:
            if args.json:
                emit({"source": src, "error": err, "entries": []})
            else:
                print("error: %s" % err, file=sys.stderr)
            return 0 if args.json else 1
        installed = installed_info(args.skill_dir or default_skill_dir()).get("version")
        try:
            chosen = select_entries(parse_changelog(text), args, installed)
        except ValueError as e:
            print("error: %s" % e, file=sys.stderr)
            return 2
        if args.json:
            emit({"source": src, "installedVersion": installed, "entries": chosen})
        elif not chosen:
            print("(no matching CHANGELOG entries in %s)" % src)
        else:
            print("\n".join(e["body"] for e in chosen).rstrip())
        return 0
    if args.cmd == "projects":
        emit(projects(args))
        return 0
    if args.cmd == "release-check":
        r = release_check(args)
        emit(r)
        return 0 if r["ok"] else 1
    p.print_help()
    return 2


if __name__ == "__main__":
    sys.exit(main())
