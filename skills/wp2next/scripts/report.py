#!/usr/bin/env python3
"""wp2next completion report: an opt-in count of COMPLETED migrations. Python 3.9+, stdlib only.

The project's public website counts finished migrations. Nothing is sent automatically: the agent
shows the exact draft and runs `send --yes` only after the user said yes (references/commands/report.md).

Usage:
  report.py check  [--project [FILE]] [--check-url URL] [--timeout S] [--json]
  report.py draft  [--project [FILE]] [--showcase --client-permission] [--source-type T] [--agent A]
                   [--out DIR] [--json]
  report.py send   [--project [FILE]] [--showcase --client-permission] [--resend] [--dry-run | --yes]
                   [--via auto|gh|endpoint|print] [--check-url URL] [--timeout S]
  report.py record --status not-asked|declined|pending|sent [--mode anonymous|showcase]
                   [--issue-url URL] [--project [FILE]]

check   Is the migration complete? phases 1-12 done; the production domain answers 200 (redirects
        followed) and is not a *.vercel.app preview; parity.signedOff set (or mode facelift); the
        newest .wp2next/seo/parity-*.json has 0 blockers. Prints each check; exit 1 if any fails.
draft   Builds the payload and the issue body, writes .wp2next/report/draft.{json,md}, runs
        scrub-check.py on them (must pass). Anonymous fields only: wp2nextVersion, mode, sourceType,
        pageCountBucket, agent, month, reportId. --showcase adds displayName and domain, and only
        together with --client-permission (the client said yes to being listed).
send    check + draft, then ONE of: POST the JSON to report.endpoint (https, set in user or project
        config; anonymous reports only), `gh issue create` on MTRCio/wp2next, or print the body and
        the new-issue link. Refuses when report.status is "sent" (use --resend), in CI, and without
        --yes (or --dry-run, which sends nothing and changes nothing).
record  Writes report.status (and mode / issueUrl) to wp2next.json, e.g. "declined" after a "No".

Exit codes: 0 ok, 1 check/scrub failed or refused, 2 usage error, 3 transport failed.
Environment: WP2NEXT_REPO overrides the GitHub repo (default MTRCio/wp2next).
"""

import argparse
import datetime
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid

SCRIPTS = os.path.dirname(os.path.abspath(__file__))
DEFAULT_REPO = "MTRCio/wp2next"
LABEL = "migration-completed"
USER_AGENT = "wp2next-report"
SCHEMA = 1
# playbook file / notes slug -> sourceType
SOURCE_ALIASES = {
    "gutenberg": "gutenberg", "block-editor": "gutenberg",
    "php-template-themes": "php-templates", "php-templates": "php-templates", "php-template": "php-templates",
    "block-themes-rest": "block-theme", "block-theme": "block-theme", "block-themes": "block-theme",
    "elementor": "elementor", "elementor-pro": "elementor", "divi": "divi", "divi-builder": "divi",
    "wpbakery": "wpbakery", "js_composer": "wpbakery", "js-composer": "wpbakery",
    "beaver-builder": "beaver-builder", "bb-plugin": "beaver-builder", "bricks": "bricks", "oxygen": "oxygen",
    "avada": "avada", "fusion-builder": "avada",
}
# When several match (a block theme with a page builder on some pages), the builder wins.
SOURCE_PRIORITY = ["elementor", "divi", "wpbakery", "beaver-builder", "bricks", "oxygen", "avada",
                   "php-templates", "block-theme", "gutenberg"]
BUCKETS = [(10, "1-10"), (50, "11-50"), (200, "51-200")]
PREVIEW_HOST_RE = re.compile(r"(^|\.)vercel\.app$", re.I)


def die(msg, code=2):
    sys.stderr.write("report.py: %s\n" % msg)
    sys.exit(code)


def _load(name, filename):
    spec = importlib.util.spec_from_file_location(name, os.path.join(SCRIPTS, filename))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


CFG = _load("wp2next_config", "config.py")
# One list each, shared with config.py's schema.
STATUSES = CFG.REPORT_STATUS
LISTINGS = CFG.REPORT_MODES
SOURCE_TYPES = CFG.REPORT_SOURCE_TYPES
AGENTS = CFG.AGENTS
ENDPOINT_RE = CFG.ENDPOINT_URL_RE


def _dashboard():
    try:
        return _load("wp2next_status_dashboard", "status-dashboard.py")
    except Exception:
        return None


# --------------------------------------------------------------------------------------
# Project
# --------------------------------------------------------------------------------------
def project_path(arg):
    p = CFG.resolve_project(arg if arg is not None else True)
    if not p:
        die("no wp2next.json found; run from the project repo or pass --project FILE", 2)
    return p


def load_project(path):
    data = CFG.load_json(path)
    if data is None:
        die("cannot read %s" % path, 2)
    return data


def user_config():
    return CFG.load_json(CFG.user_config_path()) or {}


def report_cfg(project):
    r = project.get("report")
    return r if isinstance(r, dict) else {}


def save_report(path, changes):
    data = load_project(path)
    rep = dict(report_cfg(data))
    rep.update(changes)
    for k, v in (("status", "not-asked"), ("mode", ""), ("id", ""), ("sentAt", ""), ("issueUrl", ""),
                 ("endpoint", "")):
        rep.setdefault(k, v)
    data["report"] = rep
    errors, _ = CFG.validate({"report": rep}, CFG.PROJECT_SCHEMA, os.path.basename(path))
    if errors:
        die("not saved: %s" % "; ".join(errors), 1)
    CFG.write_json(path, data)
    return rep


def ensure_id(path, project, persist=True):
    """The report ID: random, made once, kept in wp2next.json so a resend is recognizable."""
    rid = report_cfg(project).get("id") or ""
    if not CFG.GUID_RE.match(rid):
        rid = str(uuid.uuid4())
        if not persist:
            return rid
        save_report(path, {"id": rid})
        project.setdefault("report", {})["id"] = rid
    return rid


# --------------------------------------------------------------------------------------
# Completion check
# --------------------------------------------------------------------------------------
def http_status(url, timeout):
    """(status, final_url, error). HEAD first, GET when HEAD isn't answered with 200."""
    opener = urllib.request.build_opener()          # follows 301/302/303/307/308
    last = (None, url, "")
    for method in ("HEAD", "GET"):
        req = urllib.request.Request(url, method=method, headers={"User-Agent": USER_AGENT})
        try:
            with opener.open(req, timeout=timeout) as resp:
                last = (resp.status, resp.geturl(), "")
        except urllib.error.HTTPError as e:
            last = (e.code, e.geturl() if hasattr(e, "geturl") else url, "")
        except Exception as e:                     # DNS, TLS, timeout, refused
            last = (None, url, str(getattr(e, "reason", e)))
        if last[0] == 200:
            return last
    return last


def latest_seo_parity(root):
    dash = _dashboard()
    if dash is not None:
        try:
            from pathlib import Path
            return dash.load_seo(Path(root)).get("parity")
        except Exception:
            pass
    d = os.path.join(root, ".wp2next", "seo")
    files = sorted(f for f in os.listdir(d) if f.startswith("parity-") and f.endswith(".json")) if os.path.isdir(d) else []
    if not files:
        return None
    try:
        with open(os.path.join(d, files[-1]), encoding="utf-8") as fh:
            data = json.load(fh)
    except (OSError, ValueError):
        return {"file": files[-1], "blockers": None}
    s = data.get("summary") or {}
    b = s.get("blockers", (data.get("counts") or {}).get("blocker", data.get("blockers")))
    if isinstance(b, list):
        b = len(b)
    return {"file": files[-1], "blockers": b if isinstance(b, int) else 0}


def run_checks(path, project, check_url=None, timeout=10.0):
    root = os.path.dirname(path)
    results = []

    phases = project.get("phases") if isinstance(project.get("phases"), dict) else {}
    open_ = [str(i) for i in range(1, 13) if phases.get(str(i)) != "done"]
    results.append(("phases", not open_, "phases 1-12 done" if not open_ else
                    "not done: phase %s (finish them with wp2next migrate)" % ", ".join(open_)))

    domain = (project.get("domain") or "").strip()
    url = check_url or ("https://%s/" % domain if domain else "")
    if not url:
        results.append(("domain", False, "no production domain in wp2next.json (set `domain`)"))
    else:
        host = urllib.parse.urlsplit(url).hostname or ""
        if PREVIEW_HOST_RE.search(host) or PREVIEW_HOST_RE.search(domain):
            results.append(("domain", False, "%s is a Vercel preview host, not the production domain" % host))
        else:
            status, final, err = http_status(url, timeout)
            fhost = urllib.parse.urlsplit(final).hostname or ""
            if status == 200 and PREVIEW_HOST_RE.search(fhost):
                results.append(("domain", False, "the domain redirects to a Vercel preview host (%s)" % fhost))
            elif status == 200:
                results.append(("domain", True, "production domain answers 200"))
            else:
                results.append(("domain", False, "production domain answered %s%s" % (
                    status if status else "nothing", (" (%s)" % err) if err else "")))

    mode = project.get("mode") or ""
    signed = (project.get("parity") or {}).get("signedOff") if isinstance(project.get("parity"), dict) else None
    if mode == "facelift":
        results.append(("parity", True, "facelift mode: no visual parity sign-off needed"))
    elif isinstance(signed, dict) and signed.get("date"):
        results.append(("parity", True, "parity signed off %s" % signed.get("date")))
    else:
        results.append(("parity", False, "parity.signedOff is not set (record the sign-off from phase 9)"))

    seo = latest_seo_parity(root)
    if not seo:
        results.append(("seo", False, "no SEO parity report in .wp2next/seo/: run wp2next seo parity"))
    elif seo.get("blockers"):
        results.append(("seo", False, "SEO parity has %s blocker(s) (%s): fix them or approve each as a departure"
                        % (seo["blockers"], seo.get("file", ""))))
    else:
        results.append(("seo", True, "SEO parity: 0 blockers (%s)" % seo.get("file", "")))
    return results


def print_checks(results, as_json=False):
    if as_json:
        print(json.dumps({"ok": all(r[1] for r in results),
                          "checks": [{"name": n, "ok": ok, "detail": d} for n, ok, d in results]}, indent=2))
        return
    for name, ok, detail in results:
        print("%s %-7s %s" % ("PASS" if ok else "FAIL", name, detail))
    failed = [r[0] for r in results if not r[1]]
    print("complete: yes" if not failed else "complete: no (%s)" % ", ".join(failed))


# --------------------------------------------------------------------------------------
# Payload
# --------------------------------------------------------------------------------------
def detect_source_type(root, project):
    rep = report_cfg(project)
    for v in (rep.get("sourceType"), project.get("sourceType"),
              (project.get("source") or {}).get("type") if isinstance(project.get("source"), dict) else None):
        if isinstance(v, str) and v:
            return SOURCE_ALIASES.get(v.lower(), v.lower() if v.lower() in SOURCE_TYPES else "other")
    found = set()
    try:
        with open(os.path.join(root, "CLAUDE.md"), encoding="utf-8") as fh:
            text = fh.read()
        for slug in re.findall(r"playbooks/([a-z0-9_-]+)\.md", text):
            if slug in SOURCE_ALIASES:
                found.add(SOURCE_ALIASES[slug])
    except OSError:
        pass
    notes = os.path.join(root, ".wp2next", "notes")
    if os.path.isdir(notes):
        for f in os.listdir(notes):
            if f.endswith(".md"):
                found.add(SOURCE_ALIASES.get(f[:-3].lower(), "other"))
    for s in SOURCE_PRIORITY:
        if s in found:
            return s
    return "other"


def page_count(root):
    p = os.path.join(root, "content", "urls.txt")
    if os.path.isfile(p):
        with open(p, encoding="utf-8", errors="replace") as fh:
            n = sum(1 for line in fh if line.strip() and not line.lstrip().startswith("#"))
        if n:
            return n
    r = os.path.join(root, "content", "rendered")
    if os.path.isdir(r):
        n = sum(1 for f in os.listdir(r) if f.endswith(".html"))
        if n:
            return n
    return 0


def bucket(n):
    if n <= 0:
        return "unknown"
    for top, label in BUCKETS:
        if n <= top:
            return label
    return "201+"


def detect_agent(project):
    merged = CFG.deep_merge(user_config(), project)
    v = (merged.get("agent") or {}).get("primary") if isinstance(merged.get("agent"), dict) else ""
    if v in AGENTS:
        return v
    if os.environ.get("CLAUDECODE"):
        return "claude-code"
    if any(k.startswith("CODEX_") for k in os.environ):
        return "codex"
    if any(k.startswith("CURSOR_") for k in os.environ):
        return "cursor"
    return "other"


def build_payload(path, project, showcase=False, permission=False, source_type=None, agent=None, persist=True):
    if showcase and not permission:
        die("--showcase needs --client-permission: list the site only after the client said yes", 2)
    root = os.path.dirname(path)
    rid = ensure_id(path, project, persist)
    version = ((project.get("wp2next") or {}).get("version") if isinstance(project.get("wp2next"), dict) else "") \
        or CFG.skill_version() or "unknown"
    st = (source_type or detect_source_type(root, project)).lower()
    st = SOURCE_ALIASES.get(st, st if st in SOURCE_TYPES else "other")
    ag = agent if agent in AGENTS else detect_agent(project)
    payload = {
        "schema": SCHEMA,
        "reportId": rid,
        "listing": "showcase" if showcase else "anonymous",
        "wp2nextVersion": version,
        "mode": project.get("mode") if project.get("mode") in ("pixel", "faithful", "facelift") else "other",
        "sourceType": st,
        "pageCountBucket": bucket(page_count(root)),
        "agent": ag,
        "month": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m"),
    }
    if showcase:
        name = (project.get("displayName") or "").strip()
        domain = (project.get("domain") or "").strip()
        if not name or not domain:
            die("showcase needs displayName and domain in wp2next.json", 2)
        payload["displayName"] = name
        payload["domain"] = domain
    return payload


def title_of(p):
    return "Migration completed: %s / %s" % (p["mode"], p["sourceType"])


def body_of(p):
    rows = [("Report ID", p["reportId"]), ("Listing", p["listing"]), ("wp2next version", p["wp2nextVersion"]),
            ("Migration mode", p["mode"]), ("Source type", p["sourceType"]), ("Pages", p["pageCountBucket"]),
            ("AI tool", p["agent"]), ("Month completed", p["month"])]
    if p["listing"] == "showcase":
        rows += [("Site name (showcase)", p["displayName"]), ("Domain (showcase)", p["domain"])]
    out = []
    for label, value in rows:
        out += ["### %s" % label, "", str(value), ""]
    out += ["### Privacy check", "", "- [x] No client data included (no contact details, IDs, keys or URLs)"]
    if p["listing"] == "showcase":
        out.append("- [x] The client gave permission to list the site name and domain in the showcase")
    out += ["", "### Payload", "", "```json", json.dumps(p, indent=2), "```", "",
            "_Sent with `wp2next report`. Posting from a GitHub account shows that account on this issue;"
            " \"anonymous\" means no client data, not no identity._", ""]
    return "\n".join(out)


def write_draft(root, payload, out_dir=None):
    d = out_dir or os.path.join(root, ".wp2next", "report")
    os.makedirs(d, exist_ok=True)
    jp, mp = os.path.join(d, "draft.json"), os.path.join(d, "draft.md")
    with open(jp, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=2)
        fh.write("\n")
    with open(mp, "w", encoding="utf-8") as fh:
        fh.write(body_of(payload))
    return jp, mp


def scrub(root, payload, out_dir=None):
    """scrub-check.py on the draft. For a showcase draft the two consented fields are swapped for
    placeholders first, so everything else is still checked (including the code inside the name)."""
    checked = dict(payload)
    if payload["listing"] == "showcase":
        checked["displayName"], checked["domain"] = "{DISPLAY_NAME}", "{DOMAIN}"
    d = os.path.join(out_dir or os.path.join(root, ".wp2next", "report"), ".scrub")
    jp, mp = write_draft(root, checked, d)
    cmd = [sys.executable, os.path.join(SCRIPTS, "scrub-check.py"), jp, mp, "--project",
           os.path.join(root, CFG.PROJECT_FILE)]
    r = subprocess.run(cmd, capture_output=True, encoding="utf-8", errors="replace")
    shutil.rmtree(d, ignore_errors=True)
    return r.returncode == 0, (r.stdout + r.stderr).strip()


def make_draft(path, project, a):
    payload = build_payload(path, project, a.showcase, a.client_permission, a.source_type, a.agent,
                            persist=not getattr(a, "dry_run", False))
    root = os.path.dirname(path)
    jp, mp = write_draft(root, payload, a.out)
    ok, out = scrub(root, payload, a.out)
    return payload, jp, mp, ok, out


# --------------------------------------------------------------------------------------
# Transport
# --------------------------------------------------------------------------------------
def endpoint_of(project):
    user_rep = user_config().get("report")
    for src in (report_cfg(project).get("endpoint"), user_rep.get("endpoint") if isinstance(user_rep, dict) else ""):
        if isinstance(src, str) and src.strip():
            ep = src.strip()
            if not ENDPOINT_RE.match(ep):
                die("report.endpoint must be an https:// URL (plain http is allowed only for localhost testing)", 2)
            return ep
    return ""


# Fields the project website's /api/report/ accepts (apps/web/src/lib/report.ts, schema 1).
ENDPOINT_FIELDS = ("schema", "reportId", "wp2nextVersion", "mode", "sourceType", "pageCountBucket", "agent", "month")


def endpoint_body(payload):
    """The wire body for the counter endpoint: anonymous fields only, in the website's contract."""
    if payload.get("listing") != "anonymous":
        die("the endpoint takes anonymous reports only; showcase reports go through a GitHub issue", 2)
    if not re.match(r"^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$", str(payload.get("wp2nextVersion", ""))):
        die("wp2nextVersion is not a version number; set wp2next.version in wp2next.json", 2)
    return {k: payload[k] for k in ENDPOINT_FIELDS}


def post_endpoint(url, payload, timeout=10.0):
    data = json.dumps(endpoint_body(payload)).encode("utf-8")
    req = urllib.request.Request(url, data=data, method="POST",
                                 headers={"Content-Type": "application/json", "User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return 200 <= resp.status < 300, "HTTP %d" % resp.status
    except urllib.error.HTTPError as e:
        return False, "HTTP %d" % e.code
    except Exception as e:
        return False, str(getattr(e, "reason", e))


def gh_ready(repo):
    if not shutil.which("gh"):
        return False, "gh is not installed"
    if subprocess.run(["gh", "auth", "status"], capture_output=True).returncode != 0:
        return False, "gh is not logged in (gh auth login)"
    if subprocess.run(["gh", "repo", "view", repo, "--json", "name"], capture_output=True).returncode != 0:
        return False, "%s is not reachable with gh" % repo
    return True, ""


def gh_create(repo, title, body_file):
    base = ["gh", "issue", "create", "--repo", repo, "--title", title, "--body-file", body_file]
    r = subprocess.run(base + ["--label", LABEL], capture_output=True, encoding="utf-8", errors="replace")
    note = ""
    if r.returncode != 0 and "label" in (r.stderr or "").lower():
        r = subprocess.run(base, capture_output=True, encoding="utf-8", errors="replace")
        note = " (label %s not found; a maintainer adds it)" % LABEL
    url = (r.stdout or "").strip().splitlines()[-1] if r.returncode == 0 and r.stdout.strip() else ""
    return r.returncode == 0, url, (r.stderr or "").strip() + note


def in_ci():
    return any(os.environ.get(k) for k in ("CI", "GITHUB_ACTIONS", "GITLAB_CI", "BUILDKITE", "VERCEL",
                                            "CIRCLECI", "TF_BUILD", "JENKINS_URL"))


# --------------------------------------------------------------------------------------
# Commands
# --------------------------------------------------------------------------------------
def cmd_check(a):
    path = project_path(a.project)
    results = run_checks(path, load_project(path), a.check_url, a.timeout)
    print_checks(results, a.json)
    return 0 if all(r[1] for r in results) else 1


def cmd_draft(a):
    path = project_path(a.project)
    project = load_project(path)
    payload, jp, mp, ok, out = make_draft(path, project, a)
    if a.json:
        print(json.dumps({"title": title_of(payload), "payload": payload, "json": jp, "markdown": mp,
                          "scrub": "pass" if ok else "fail"}, indent=2))
    else:
        print("Title: %s\n" % title_of(payload))
        print(body_of(payload))
        print("Draft: %s\n       %s" % (jp, mp))
        print("Scrub check: %s" % ("pass" if ok else "FAIL"))
    if not ok:
        sys.stderr.write(out + "\n")
        return 1
    return 0


def mark_pending(path, rep, listing):
    """A report the user approved but that did not go out. A resend never downgrades "sent"."""
    if rep.get("status") != "sent":
        save_report(path, {"status": "pending", "mode": listing})
        return "report.status = pending"
    return "report.status stays sent (the earlier report counts)"


def cmd_send(a):
    path = project_path(a.project)
    project = load_project(path)
    rep = report_cfg(project)
    if in_ci():
        die("refusing to run in CI: a completion report is sent by a person, after a yes", 1)
    if not a.dry_run and not a.yes:
        die("send needs --yes (only after the user approved the exact draft) or --dry-run", 2)
    if rep.get("status") == "sent" and not a.resend:
        die("already sent%s (report %s). Pass --resend to send it again with the same report ID"
            % ((" on " + rep.get("sentAt")) if rep.get("sentAt") else "", rep.get("id") or "?"), 1)

    listing = "showcase" if a.showcase else "anonymous"
    if a.showcase and not a.client_permission:
        die("--showcase needs --client-permission: list the site only after the client said yes", 2)
    endpoint = endpoint_of(project)
    via = a.via
    if via == "auto":
        via = "endpoint" if endpoint and listing == "anonymous" else "gh"
    if via == "endpoint" and not endpoint:
        die("--via endpoint but report.endpoint is not set", 2)
    if via == "endpoint" and listing != "anonymous":
        die("the endpoint takes anonymous reports only; showcase entries go through a GitHub issue", 2)
    results = run_checks(path, project, a.check_url, a.timeout)
    print_checks(results)
    if not all(r[1] for r in results):
        if not a.dry_run:
            print("%s: run `wp2next report` again once the checks pass" % mark_pending(path, rep, listing))
        return 1

    payload, jp, mp, ok, out = make_draft(path, project, a)
    if not ok:
        sys.stderr.write(out + "\n")
        die("scrub check failed; nothing sent", 1)
    repo = os.environ.get("WP2NEXT_REPO") or DEFAULT_REPO
    title = title_of(payload)

    if a.dry_run:
        print("\nDRY RUN, nothing sent and wp2next.json unchanged.")
        if via == "endpoint":
            print("Would POST to %s (no auth, 10 s timeout):\n%s" % (endpoint, json.dumps(endpoint_body(payload), indent=2)))
        elif via == "gh":
            print("Would run: gh issue create --repo %s --label %s --title %s --body-file %s"
                  % (repo, LABEL, json.dumps(title), mp))
        else:
            print("Would print the body and https://github.com/%s/issues/new/choose" % repo)
        return 0

    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    if via == "endpoint":
        sent, info = post_endpoint(endpoint, payload, a.timeout)
        if not sent:
            if info == "HTTP 503":
                print("The counter isn't collecting reports yet; open a GitHub issue labeled %s instead:"
                      " https://github.com/%s/issues/new/choose (or run report again without report.endpoint). %s"
                      % (LABEL, repo, mark_pending(path, rep, listing)))
                return 3
            print("POST to the endpoint failed: %s. %s" % (info, mark_pending(path, rep, listing)))
            return 3
        save_report(path, {"status": "sent", "mode": listing, "sentAt": now, "issueUrl": ""})
        print("Sent to %s (%s). report.status = sent" % (endpoint, info))
        return 0

    if via == "gh":
        ready, why = gh_ready(repo)
        if ready:
            created, url, err = gh_create(repo, title, mp)
            if created:
                save_report(path, {"status": "sent", "mode": listing, "sentAt": now, "issueUrl": url})
                print("Issue created: %s%s\nreport.status = sent" % (url, (" " + err) if err else ""))
                return 0
            print("gh issue create failed: %s" % (err or "unknown error"))
        else:
            print("Can't post with gh: %s" % why)
    # print fallback
    state = mark_pending(path, rep, listing)
    print("\nPost it by hand: open https://github.com/%s/issues/new/choose, pick \"Migration completed\","
          " and paste the fields below (title: %s).\n" % (repo, title))
    print(body_of(payload))
    print("After posting: python3 \"$SKILL/scripts/report.py\" record --status sent --issue-url <url>")
    print(state)
    return 0


def cmd_record(a):
    path = project_path(a.project)
    changes = {"status": a.status}
    if a.mode:
        changes["mode"] = a.mode
    elif a.status in ("declined", "not-asked"):
        changes["mode"] = ""
    if a.issue_url:
        changes["issueUrl"] = a.issue_url
    if a.status == "sent":
        changes["sentAt"] = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    if a.status in ("pending", "sent"):
        ensure_id(path, load_project(path))
    rep = save_report(path, changes)
    print("report.status = %s%s" % (rep["status"], (" (%s)" % rep["mode"]) if rep.get("mode") else ""))
    return 0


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
    ap = argparse.ArgumentParser(prog="report.py", description=__doc__.split("\n\n")[0],
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    def common(sp):
        sp.add_argument("--project", nargs="?", const=True, default=None,
                        help="wp2next.json or its folder (default: nearest one above the current folder)")

    def checks(sp):
        sp.add_argument("--check-url", help="URL to test instead of https://<domain>/ (for testing; "
                                            "*.vercel.app is always refused)")
        sp.add_argument("--timeout", type=float, default=10.0, help="seconds per request (default 10)")

    def drafting(sp):
        sp.add_argument("--showcase", action="store_true", help="add displayName and domain (needs --client-permission)")
        sp.add_argument("--client-permission", action="store_true", help="the client agreed to be listed in the showcase")
        sp.add_argument("--source-type", choices=SOURCE_TYPES + sorted(SOURCE_ALIASES), help="override the detected source type")
        sp.add_argument("--agent", choices=AGENTS, help="override the detected AI tool")
        sp.add_argument("--out", help="draft folder (default: <repo>/.wp2next/report)")

    sp = sub.add_parser("check", help="is the migration complete?")
    common(sp)
    checks(sp)
    sp.add_argument("--json", action="store_true")
    sp.set_defaults(func=cmd_check)

    sp = sub.add_parser("draft", help="build and scrub the report")
    common(sp)
    drafting(sp)
    sp.add_argument("--json", action="store_true")
    sp.set_defaults(func=cmd_draft)

    sp = sub.add_parser("send", help="send the report (after the user approved the draft)")
    common(sp)
    checks(sp)
    drafting(sp)
    sp.add_argument("--resend", action="store_true", help="send again although report.status is sent")
    g = sp.add_mutually_exclusive_group()
    g.add_argument("--dry-run", action="store_true", help="show what would be sent; send nothing, change nothing")
    g.add_argument("--yes", action="store_true", help="the user approved this exact draft")
    sp.add_argument("--via", choices=["auto", "gh", "endpoint", "print"], default="auto",
                    help="auto = endpoint when report.endpoint is set (anonymous only), else gh, else print")
    sp.set_defaults(func=cmd_send)

    sp = sub.add_parser("record", help="write report.status to wp2next.json")
    common(sp)
    sp.add_argument("--status", required=True, choices=STATUSES)
    sp.add_argument("--mode", choices=LISTINGS)
    sp.add_argument("--issue-url")
    sp.set_defaults(func=cmd_record)

    a = ap.parse_args(argv)
    return a.func(a)


if __name__ == "__main__":
    sys.exit(main())
