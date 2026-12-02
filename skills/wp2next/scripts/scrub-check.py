#!/usr/bin/env python3
"""wp2next scrub check. Python 3.9+, standard library only.

Checks text that is about to leave the machine (a feedback issue, a playbook PR) for anything that
identifies a client or leaks a secret. Exit 0 = clean, 1 = findings, 2 = usage error.

What it looks for:
  project    values from wp2next.json: code, displayName, domain (and its main label), localSlug,
             repo, vercelProject, studioHost, sanity.projectId / org, github.owner, vercel.team,
             tag IDs, CMP id, form recipients, secret-store names
  user       identifying values from the user config: profile.orgName, github.owner, vercel.team,
             sanity.org (skip with --no-user-config)
  extra      anything passed with --extra / --extra-file (people's names, street names, products)
  email      any address outside the reserved example domains
  phone      phone-number shapes (555-01xx fictional numbers are allowed)
  ip         public IPv4 addresses (private, loopback and documentation ranges are allowed)
  secret     GitHub (gh*_ / github_pat_), Stripe-style sk_/rk_/whsec_, sk-..., Resend re_..., JWTs,
             AWS access keys, Slack tokens, Google API keys, Sanity-style sk tokens, 1Password ops_,
             Doppler dp.*, private-key blocks, and "token = <long value>" assignments
  home-path  absolute home paths (/Users/<name>/, /home/<name>/, C:\\Users\\<name>\\)
  tag-id     real-looking GTM-, G-, AW-, UA-, GT- IDs (placeholders such as GTM-XXXXXXX,
             G-XXXXXXXXXX, AW-000000000 or AW-123456789 are allowed)
  local-host *.local hostnames other than placeholders ({LOCAL_SLUG}.local, example.local, mysite.local)

Matched values are masked in the output; secrets show only their prefix and length.
A line containing "scrub-check: allow" is skipped (use sparingly, say why on the same line).

Usage:
  scrub-check.py PATH [PATH ...] [--project FILE|DIR] [--no-project] [--user-config FILE]
                 [--no-user-config] [--extra TERM ...] [--extra-file FILE] [--allow TERM ...]
                 [--json] [--redact]
  scrub-check.py --self-test        (checks the detectors against built-in fixtures)
  PATH may be a file, a directory (walked; .git, node_modules, .next and similar are skipped) or "-"
  for stdin. Without --project the nearest wp2next.json above the current directory is used, if any.
  --redact (one input only) prints the input with every finding replaced by a placeholder
  ({DOMAIN}, {CODE}, <email>, <secret>, ...) on stdout; findings still go to stderr and the exit
  code is unchanged, so run the check again on the redacted text before using it.
"""

import argparse
import ipaddress
import json
import os
import re
import sys

PROJECT_FILE = "wp2next.json"
SKIP_DIRS = {".git", "node_modules", ".next", ".turbo", ".vercel", "dist", "build", "out", "__pycache__",
             ".venv", "venv", ".cache", "coverage"}
MAX_BYTES = 2 * 1024 * 1024
ALLOW_MARK = "scrub-check: allow"

# ----------------------------------------------------------------------------------------------
# Project and user terms
# ----------------------------------------------------------------------------------------------
# (dotted key, placeholder used by --redact)
PROJECT_KEYS = [
    ("domain", "{DOMAIN}"),
    ("displayName", "{DISPLAY_NAME}"),
    ("code", "{CODE}"),
    ("localSlug", "{LOCAL_SLUG}"),
    ("repo", "{REPO_NAME}"),
    ("vercelProject", "{VERCEL_PROJECT}"),
    ("studioHost", "{STUDIO_HOST}"),
    ("sanity.projectId", "{SANITY_PROJECT_ID}"),
    ("sanity.org", "{SANITY_ORG}"),
    ("github.owner", "{GITHUB_OWNER}"),
    ("vercel.team", "{VERCEL_TEAM}"),
    ("profile.orgName", "{ORG_NAME}"),
    ("tracking.gtm", "GTM-XXXXXXX"),
    ("tracking.ga4", "G-XXXXXXXXXX"),
    ("tracking.gscProperty", "{GSC_PROPERTY}"),
    ("tracking.cmp.id", "{CMP_ID}"),
    ("secrets.namespace", "{SECRETS_NAMESPACE}"),
    ("secrets.vault", "{SECRETS_VAULT}"),
    ("secrets.record", "{SECRETS_RECORD}"),
    ("secrets.project", "{SECRETS_PROJECT}"),
    ("secrets.environmentId", "{SECRETS_ENV_ID}"),
]
USER_KEYS = [
    ("profile.orgName", "{ORG_NAME}"),
    ("github.owner", "{GITHUB_OWNER}"),
    ("vercel.team", "{VERCEL_TEAM}"),
    ("sanity.org", "{SANITY_ORG}"),
]
# Values that are too generic to report even if they appear in config.
GENERIC_VALUES = {
    "wp2next", "web", "site", "studio", "app", "main", "production", "staging", "dev", "test", "local",
    "example", "example.com", "example-studio", "acme", "client", "my-site", "mysite", "default", "none",
    "true", "false", "null", "pixel", "faithful", "facelift", "ga4", "gtm",
}
MIN_TERM = 3


def dget(data, key):
    node = data
    for part in key.split("."):
        if not isinstance(node, dict) or part not in node:
            return None
        node = node[part]
    return node


def load_json(path):
    try:
        with open(path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
    except (OSError, ValueError) as exc:
        die("cannot read %s: %s" % (path, exc))
    if not isinstance(data, dict):
        die("%s must contain a JSON object" % path)
    return data


def find_project_file(start=None):
    d = os.path.abspath(start or os.getcwd())
    while True:
        cand = os.path.join(d, PROJECT_FILE)
        if os.path.isfile(cand):
            return cand
        parent = os.path.dirname(d)
        if parent == d:
            return None
        d = parent


def user_config_path():
    override = os.environ.get("WP2NEXT_CONFIG")
    if override:
        return os.path.abspath(os.path.expanduser(override))
    base = os.environ.get("XDG_CONFIG_HOME") or os.path.join(os.path.expanduser("~"), ".config")
    return os.path.join(base, "wp2next", "config.json")


def add_term(terms, value, source, placeholder):
    if not isinstance(value, (str, int)) or isinstance(value, bool):
        return
    value = str(value).strip()
    code = terms.get("__code__")
    if code and "{code}" in value:
        value = value.replace("{code}", code)
    if not value or "{" in value or len(value) < MIN_TERM:
        return
    if value.lower() in GENERIC_VALUES:
        return
    key = value.lower()
    if key not in terms:
        terms[key] = (value, source, placeholder)


# Keys under tracking.tags that hold settings, not IDs.
TAG_NON_ID_KEYS = {"note", "mode", "type", "name", "consent", "consenttype", "consentstatus", "consentsettings",
                   "pageview", "remarketing", "enabled", "wponly", "currency", "value", "leadparams"}
# Default / generic monday.com column and group ids (not client-specific).
GENERIC_MONDAY_IDS = {"name", "email", "phone", "status", "text", "long_text", "date", "link", "numbers",
                      "dropdown", "person", "people", "topics", "subitems", "item_id", "creation_log"}


def id_leaves(node, path):
    """Yield (path, value) for every ID-like string/number leaf under node."""
    if isinstance(node, dict):
        for k, v in node.items():
            if str(k).lower() in TAG_NON_ID_KEYS:
                continue
            yield from id_leaves(v, "%s.%s" % (path, k))
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from id_leaves(v, "%s.%d" % (path, i))
    elif isinstance(node, bool):
        return
    elif isinstance(node, (str, int, float)):
        text = str(node).strip()
        if text and " " not in text:
            yield path, text


def project_terms(data, terms, label):
    code = data.get("code")
    if isinstance(code, str) and code:
        terms.setdefault("__code__", code)
    for key, ph in PROJECT_KEYS:
        add_term(terms, dget(data, key), "%s:%s" % (label, key), ph)
    domain = dget(data, "domain")
    if isinstance(domain, str) and "." in domain:
        host = domain.lower()
        if host.startswith("www."):
            host = host[4:]
        add_term(terms, host, "%s:domain" % label, "{DOMAIN}")
        main_label = host.split(".")[0]
        if len(main_label) >= 4:
            add_term(terms, main_label, "%s:domain (name part)" % label, "{CODE}")
    tags = dget(data, "tracking.tags")
    if isinstance(tags, dict):
        # Every string/number leaf is treated as an ID (id, leadLabel, contactLabel, leadConversionId,
        # leadEventId, ...), so new tag fields are covered without listing them here. Booleans,
        # known non-ID settings and free text (contains a space) are skipped.
        for path, v in id_leaves(tags, "tracking.tags"):
            add_term(terms, v, "%s:%s" % (label, path), "{TAG_ID}")
    hs_forms = dget(data, "forms.hubspot.forms")
    if isinstance(hs_forms, dict):
        for fk, fv in hs_forms.items():
            if isinstance(fv, dict):
                fv = fv.get("guid")
            add_term(terms, fv, "%s:forms.hubspot.forms.%s" % (label, fk), "{FORM_ID}")
    boards = dget(data, "forms.monday.boards")
    if isinstance(boards, dict):
        for bk, b in boards.items():
            if not isinstance(b, dict):
                continue
            where = "%s:forms.monday.boards.%s" % (label, bk)
            add_term(terms, b.get("boardId"), where + ".boardId", "{FORM_ID}")
            groups = b.get("groups")
            if isinstance(groups, dict):
                for gk, gv in groups.items():
                    if str(gv).strip().lower() not in GENERIC_MONDAY_IDS:
                        add_term(terms, gv, "%s.groups.%s" % (where, gk), "{FORM_ID}")
            cols = b.get("columns")
            if isinstance(cols, dict):
                for ck, cv in cols.items():
                    cid = cv.get("id") if isinstance(cv, dict) else cv
                    if str(cid or "").strip().lower() not in GENERIC_MONDAY_IDS:
                        add_term(terms, cid, "%s.columns.%s" % (where, ck), "{FORM_ID}")
    recips = dget(data, "forms.recipients")
    if isinstance(recips, list):
        for r in recips:
            if isinstance(r, dict):
                for v in r.values():
                    add_term(terms, v, "%s:forms.recipients" % label, "<email>")
            else:
                add_term(terms, r, "%s:forms.recipients" % label, "<email>")


def user_terms(data, terms):
    for key, ph in USER_KEYS:
        add_term(terms, dget(data, key), "user:%s" % key, ph)


# ----------------------------------------------------------------------------------------------
# Generic detectors
# ----------------------------------------------------------------------------------------------
EMAIL_RE = re.compile(r"(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})\b")
EMAIL_ALLOW_DOMAINS = ("example.com", "example.org", "example.net", "users.noreply.github.com",
                       "noreply.github.com")
EMAIL_ALLOW_TLDS = (".example", ".test", ".invalid", ".localhost", ".local")
EMAIL_ALLOW_FULL = {"noreply@anthropic.com", "legal@mtrc.io"}  # commit attribution trailer; the project's published legal contact
EMAIL_PLACEHOLDER_DOMAIN = re.compile(r"^(your|my|client|company|business|domain|site|acme)[a-z-]*\.[a-z]{2,}$")

PHONE_RE = re.compile(
    r"(?<![\w.+/-])(?:"
    r"\+\d{1,3}[ .-]?\(?\d{1,4}\)?(?:[ .-]?\d{2,4}){2,4}"          # international
    r"|\(\d{3}\)[ .-]?\d{3}[ .-]\d{4}"                              # (555) 123-4567  scrub-check: allow
    r"|\d{3}[.-]\d{3}[.-]\d{4}"                                     # 555-123-4567 / 555.123.4567  scrub-check: allow
    r")(?![\w.-]*\d)"
)
IPV4_RE = re.compile(r"(?<![\w.])(\d{1,3}(?:\.\d{1,3}){3})(?![\w.]*\d)")
IP_DOC_NETS = [ipaddress.ip_network(n) for n in ("192.0.2.0/24", "198.51.100.0/24", "203.0.113.0/24")]

SECRET_PATTERNS = [
    ("github token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b")),
    ("github token", re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}\b")),
    ("stripe-style key", re.compile(r"\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{10,}\b")),
    ("webhook signing secret", re.compile(r"\bwhsec_[A-Za-z0-9+/=]{16,}\b")),
    ("api key (sk-)", re.compile(r"\bsk-[A-Za-z0-9_-]{20,}\b")),
    ("resend key", re.compile(r"\bre_[A-Za-z0-9_]{16,}\b")),
    ("jwt", re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}")),
    ("aws access key", re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b")),
    ("aws secret key", re.compile(r"(?i)aws_?secret_?access_?key\s*[:=]\s*[\"']?([A-Za-z0-9/+=]{40})")),
    ("slack token", re.compile(r"\bxox[abprs]-[A-Za-z0-9-]{10,}\b")),
    ("slack webhook", re.compile(r"https://hooks\.slack\.com/services/[A-Za-z0-9/]{20,}")),
    ("google api key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("sanity-style token", re.compile(r"\bsk[A-Za-z0-9]{60,}\b")),
    ("1password service token", re.compile(r"\bops_[A-Za-z0-9_-]{20,}")),
    ("doppler token", re.compile(r"\bdp\.(?:st|pt|sa|ct|scim|audit)\.[A-Za-z0-9_.-]{20,}")),
    ("private key", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("secret assignment", re.compile(
        r"(?i)\b[A-Z0-9_]*(?:token|secret|password|passwd|api[_-]?key|private[_-]?key)[A-Z0-9_]*\s*[:=]\s*[\"']?"
        r"([^\s\"'`]{12,})")),
]
PLACEHOLDER_HINTS = ("xxxx", "****", "...", "…", "<", ">", "{", "}", "$", "your", "example", "redacted",
                     "placeholder", "changeme", "op://", "keeper://", "process.env", "env.", "secrets.sh", "secrets.py")

HOME_RE = re.compile(r"(?<![\w@.~-])(?:/Users/|/home/|[A-Za-z]:\\\\?Users\\\\?)([^/\\\s\"'`)<>|:]+)")  # scrub-check: allow
HOME_ALLOW_NAMES = {"you", "me", "user", "username", "name", "runner", "shared", "<you>", "<user>",
                    "<name>", "$user", "${user}", "%username%", "...", "…", "*"}

TAG_RE = re.compile(r"\b(GTM-[A-Z0-9]{4,12}|GT-[A-Z0-9]{6,12}|G-[A-Z0-9]{6,14}|AW-\d{6,14}|UA-\d{4,10}-\d{1,4})\b")

LOCAL_RE = re.compile(r"(?<![\w.-])([a-z0-9][a-z0-9-]{1,62})\.local\b", re.I)
LOCAL_ALLOW = {"example", "acme", "mysite", "my-site", "site", "yoursite", "your-site", "client", "test", "demo",
               "wordpress", "wp", "localhost", "foo", "bar"}


def placeholder_like(value):
    low = value.lower()
    if any(h in low for h in PLACEHOLDER_HINTS):
        return True
    if re.search(r"[()\[\]]", value):      # a call or expression, not a literal
        return True
    core = re.sub(r"[^a-z0-9]", "", low)
    return bool(core) and (len(set(core)) <= 2)


def tag_is_placeholder(tag):
    body = tag.split("-", 1)[1]
    if tag.startswith("UA-"):
        body = body.rsplit("-", 1)[0]       # UA-000000-1: the property suffix is always small
    if re.fullmatch(r"X+", body) or re.fullmatch(r"0+", body) or re.fullmatch(r"[X0]+", body):
        return True
    if body in "1234567890123456789" or body in "ABCDEFGHIJKLMNOP":
        return True
    if not re.search(r"\d", body):          # all letters: a word (G-ANALYTICS), not an ID
        return True
    if "ABC" in body and "123" in body:      # GTM-ABC1234, G-ABCDE12345 (doc examples)
        return True
    return False


def phone_is_allowed(raw):
    digits = re.sub(r"\D", "", raw)
    if re.search(r"555(01\d\d)$", digits):   # fictional 555-0100..0199
        return True
    if len(digits) < 10 or len(digits) > 15:
        return True
    if len(set(digits)) <= 2:                # 000-000-0000 style fillers
        return True
    return False


def ip_is_allowed(raw):
    try:
        ip = ipaddress.ip_address(raw)
    except ValueError:
        return True                          # 999.1.1.1 etc.: not an address
    if ip.is_private or ip.is_loopback or ip.is_unspecified or ip.is_reserved or ip.is_multicast \
            or ip.is_link_local:
        return True
    return any(ip in n for n in IP_DOC_NETS)


def email_is_allowed(addr, domain):
    low, dom = addr.lower(), domain.lower()
    if low in EMAIL_ALLOW_FULL:
        return True
    if dom in EMAIL_ALLOW_DOMAINS or any(dom.endswith("." + d) for d in EMAIL_ALLOW_DOMAINS):
        return True
    return dom.endswith(EMAIL_ALLOW_TLDS) or bool(EMAIL_PLACEHOLDER_DOMAIN.match(dom))


# ----------------------------------------------------------------------------------------------
# Masking
# ----------------------------------------------------------------------------------------------
KNOWN_PREFIX = ("eyJ", "AKIA", "ASIA", "sk", "AIza", "-----BEGIN")


def mask(value, category):
    if category == "secret":
        prefix = re.match(r"[A-Za-z]{1,6}[_.-]", value)
        head = prefix.group(0) if prefix else next((p for p in KNOWN_PREFIX if value.startswith(p)), "")
        return "%s***(%d chars)" % (head, len(value))
    if category == "email":
        local, _, dom = value.partition("@")
        return "%s***@%s***" % (local[:1], dom[:1])
    if len(value) <= 4:
        return value[:1] + "***"
    return "%s***%s" % (value[:2], value[-1:])


REDACT_LABEL = {
    "email": "<email>", "phone": "<phone>", "ip": "<ip>", "secret": "<secret>", "home-path": "~",
    "tag-id": None, "local-host": "{LOCAL_SLUG}",
}


# ----------------------------------------------------------------------------------------------
# Scanning
# ----------------------------------------------------------------------------------------------
class Finding(object):
    __slots__ = ("path", "line", "col", "category", "detail", "value", "start", "end", "replacement")

    def __init__(self, path, line, col, category, detail, value, start, end, replacement):
        self.path, self.line, self.col = path, line, col
        self.category, self.detail, self.value = category, detail, value
        self.start, self.end, self.replacement = start, end, replacement

    def as_dict(self):
        return {"path": self.path, "line": self.line, "col": self.col, "category": self.category,
                "detail": self.detail, "masked": mask(self.value, self.category)}


def build_term_regex(terms):
    items = [(k, v) for k, v in terms.items() if k != "__code__"]
    items.sort(key=lambda kv: -len(kv[0]))
    compiled = []
    for key, (value, source, ph) in items:
        pat = re.compile(r"(?<![A-Za-z0-9])%s(?![A-Za-z0-9])" % re.escape(value), re.I)
        compiled.append((pat, value, source, ph))
    return compiled


def scan_line(text, path, lineno, term_res, allow, offset):
    out = []
    taken = []

    def overlaps(s, e):
        return any(s < te and e > ts for ts, te in taken)

    def add(cat, detail, value, s, e, repl):
        if overlaps(s, e):
            return
        if value.lower() in allow:
            return
        taken.append((s, e))
        out.append(Finding(path, lineno, s + 1, cat, detail, value, offset + s, offset + e, repl))

    # Secrets first: they are the most important to mask.
    for name, pat in SECRET_PATTERNS:
        for m in pat.finditer(text):
            if m.groups():
                val, s, e = m.group(1), m.start(1), m.end(1)
            else:
                val, s, e = m.group(0), m.start(), m.end()
            if name == "secret assignment" and (placeholder_like(val) or not re.search(r"\d", val)
                                                or "/" in val):
                continue
            add("secret", name, val, s, e, "<secret>")

    for pat, value, source, ph in term_res:
        for m in pat.finditer(text):
            add("project" if not source.startswith(("user:", "extra")) else source.split(":")[0],
                source, m.group(0), m.start(), m.end(), ph)

    for m in EMAIL_RE.finditer(text):
        if not email_is_allowed(m.group(0), m.group(1)):
            add("email", "email address", m.group(0), m.start(), m.end(), "<email>")

    for m in TAG_RE.finditer(text):
        tag = m.group(1)
        if not tag_is_placeholder(tag):
            ph = tag.split("-", 1)[0] + "-XXXXXXX"
            add("tag-id", "real-looking tag ID (use %s)" % ph, tag, m.start(1), m.end(1), ph)

    for m in PHONE_RE.finditer(text):
        if not phone_is_allowed(m.group(0)):
            add("phone", "phone number", m.group(0), m.start(), m.end(), "<phone>")

    for m in IPV4_RE.finditer(text):
        if not ip_is_allowed(m.group(1)):
            add("ip", "public IPv4 address", m.group(1), m.start(1), m.end(1), "<ip>")

    for m in HOME_RE.finditer(text):
        name = m.group(1)
        if name.lower() in HOME_ALLOW_NAMES or not re.fullmatch(r"[A-Za-z0-9._-]+", name):
            continue                         # placeholders, variables, regex text
        add("home-path", "absolute home path (use ~ or a relative path)", m.group(0), m.start(), m.end(), "~")

    for m in LOCAL_RE.finditer(text):
        slug = m.group(1).lower()
        if slug in LOCAL_ALLOW or "{" in text[max(0, m.start() - 1):m.start() + 1]:
            continue
        add("local-host", "Local site hostname", m.group(0), m.start(), m.end(), "{LOCAL_SLUG}.local")
    return out


def read_text(path):
    try:
        if path == "-":
            return sys.stdin.buffer.read().decode("utf-8-sig", "replace")   # not the Windows code page
        if os.path.getsize(path) > MAX_BYTES:
            return None
        with open(path, "rb") as fh:
            raw = fh.read()
    except OSError as exc:
        die("cannot read %s: %s" % (path, exc))
    if b"\x00" in raw[:8192]:
        return None
    return raw.decode("utf-8", errors="replace")


def iter_files(paths):
    for p in paths:
        if p == "-":
            yield p
            continue
        if not os.path.exists(p):
            die("no such file or directory: %s" % p)
        if os.path.isfile(p):
            yield p
            continue
        for root, dirs, files in os.walk(p):
            dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS)
            for f in sorted(files):
                yield os.path.join(root, f)


def scan_text(text, path, term_res, allow):
    findings = []
    offset = 0
    for i, line in enumerate(text.splitlines(True), 1):
        if ALLOW_MARK not in line:
            findings.extend(scan_line(line, path, i, term_res, allow, offset))
        offset += len(line)
    return findings


def redact(text, findings):
    parts, last = [], 0
    for f in sorted(findings, key=lambda x: x.start):
        if f.start < last:
            continue
        parts.append(text[last:f.start])
        parts.append(f.replacement or REDACT_LABEL.get(f.category) or "<redacted>")
        last = f.end
    parts.append(text[last:])
    return "".join(parts)


def die(msg, code=2):
    sys.stderr.write("scrub-check: %s\n" % msg)
    sys.exit(code)


def self_test():
    """Builds fixtures in a temp dir (fake secrets assembled at runtime) and checks the detectors."""
    import random
    import string
    import tempfile
    rnd = random.Random(1)

    def rs(n, al=string.ascii_letters + string.digits):
        return "".join(rnd.choice(al) for _ in range(n))

    project = {"code": "zorbo", "displayName": "Zorbo Plumbing Co", "domain": "zorboplumbing.com",  # scrub-check: allow (self-test fixture)
               "localSlug": "zorbo-plumbing", "repo": "zorbo-site", "sanity": {"projectId": "q7w8e9r1"},  # scrub-check: allow (self-test fixture)
               "tracking": {"gtm": "GTM-K7P2QX9", "tags": {  # scrub-check: allow (self-test fixture)
                   "google-ads": {"id": "AW-918273645", "leadLabel": "QwErTy12345", "contactLabel": "ZxCvB9876",  # scrub-check: allow (self-test fixture)
                                  "remarketing": True},
                   "linkedin": {"id": "7654321", "leadConversionId": "19283746"},  # scrub-check: allow (self-test fixture)
                   "x": {"id": "o1x2y", "leadEventId": "tw-o1x2y-abc12"}}},  # scrub-check: allow (self-test fixture)
               "forms": {"hubspot": {"forms": {"contact": "6f1a2b3c-aaaa-bbbb-cccc-1234567890ab",  # scrub-check: allow (self-test fixture)
                                               "quote": {"guid": "0a9b8c7d-1111-2222-3333-444455556666"}}},  # scrub-check: allow (self-test fixture)
                         "monday": {"boards": {"contact": {"boardId": "1234567890", "groups": {"sales": "new_group_ab12", "*": "topics"},  # scrub-check: allow (self-test fixture)
                                                           "columns": {"email": {"id": "email", "type": "email"},
                                                                       "phone": {"id": "phone_mkq1z9", "type": "phone"}}}}}}}  # scrub-check: allow (self-test fixture)
    clean = ("Site {DOMAIN} at https://{LOCAL_SLUG}.local with GTM-XXXXXXX, G-XXXXXXXXXX, AW-123456789.\n"
             "Mail you@example.com; call 555-0123; path ~/Sites and /Users/you/x; IP 10.0.0.4; v16.4.6.\n"
             "token = process.env.SANITY_TOKEN; Secrets: docs/guides/secrets.md; apps/web/.env.local\n")
    dirty = {
        "project": "Zorbo Plumbing Co moved zorboplumbing.com from zorbo-plumbing.local",  # scrub-check: allow (self-test fixture)
        "tag-id": "other container GTM-Q8R7T6Z",  # scrub-check: allow (self-test fixture)
        "email": "write to jane.doe@gmail.com",  # scrub-check: allow (self-test fixture)
        "phone": "call (415) 867-5309",  # scrub-check: allow (self-test fixture)
        "ip": "server 93.184.216.34",  # scrub-check: allow (self-test fixture)
        "home-path": "see /Users/janedoe/Sites",  # scrub-check: allow (self-test fixture)
        "secret": "gh ghp_" + rs(36) + " and RESEND_KEY=re_" + rs(28) + " and AKIA" + rs(16, string.ascii_uppercase),
        "local-host": "the old site oldclient.local",  # scrub-check: allow (self-test fixture)
    }
    # Project-derived IDs that must each be flagged as a project term (category "project").
    id_dirty = ["QwErTy12345", "ZxCvB9876", "19283746", "tw-o1x2y-abc12",  # scrub-check: allow (self-test fixture)
                "6f1a2b3c-aaaa-bbbb-cccc-1234567890ab", "0a9b8c7d-1111-2222-3333-444455556666",  # scrub-check: allow (self-test fixture)
                "1234567890", "new_group_ab12", "phone_mkq1z9"]  # scrub-check: allow (self-test fixture)
    failures = []
    with tempfile.TemporaryDirectory() as tmp:
        pj = os.path.join(tmp, PROJECT_FILE)
        with open(pj, "w", encoding="utf-8") as fh:
            json.dump(project, fh)
        terms = {}
        project_terms(project, terms, "project")
        term_res = build_term_regex(terms)
        got = scan_text(clean, "clean", term_res, set())
        if got:
            failures.append("clean text flagged: %s" % ", ".join("%s(%s)" % (f.category, f.detail) for f in got))
        for cat, text in dirty.items():
            got = scan_text(text + "\n", cat, term_res, set())
            if not any(f.category == cat for f in got):
                failures.append("%s not detected" % cat)
            for f in got:
                if f.category == "secret" and f.value in mask(f.value, "secret"):
                    failures.append("secret not masked")
        for v in id_dirty:
            if not scan_text("id " + v + "\n", "id", term_res, set()):
                failures.append("project id %s not detected" % v)
        for generic in ("email", "topics", "true"):
            if generic in terms:
                failures.append("generic value %r became a term" % generic)
        red = redact(dirty["project"], scan_text(dirty["project"], "r", term_res, set()))
        if scan_text(red, "r", term_res, set()):
            failures.append("redacted text still flagged: %s" % red)
    for f in failures:
        sys.stderr.write("self-test FAIL: %s\n" % f)
    sys.stdout.write("self-test %s (%d checks)\n" % ("FAILED" if failures else "passed", len(dirty) + len(id_dirty) + 5))
    return 1 if failures else 0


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
    argv = sys.argv[1:] if argv is None else argv
    if argv == ["--self-test"]:
        return self_test()
    ap = argparse.ArgumentParser(prog="scrub-check.py", description=__doc__.split("\n\n")[0],
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("paths", nargs="+", help="files, directories, or - for stdin")
    ap.add_argument("--project", help="wp2next.json (or its folder); default: nearest one above cwd")
    ap.add_argument("--no-project", action="store_true", help="do not load any wp2next.json")
    ap.add_argument("--user-config", help="user config path (default: the wp2next user config)")
    ap.add_argument("--no-user-config", action="store_true", help="do not load the user config")
    ap.add_argument("--extra", action="append", default=[], help="extra term to flag (repeatable)")
    ap.add_argument("--extra-file", help="file with one extra term per line (# comments allowed)")
    ap.add_argument("--allow", action="append", default=[], help="value to accept, e.g. your public handle")
    ap.add_argument("--json", action="store_true", help="print findings as JSON")
    ap.add_argument("--redact", action="store_true", help="print the single input with findings replaced")
    args = ap.parse_args(argv)

    terms = {}
    notes = []
    if not args.no_project:
        proj = args.project
        if proj:
            proj = os.path.abspath(os.path.expanduser(proj))
            if os.path.isdir(proj):
                proj = os.path.join(proj, PROJECT_FILE)
            if not os.path.isfile(proj):
                die("project file not found: %s" % proj)
        else:
            proj = find_project_file()
        if proj:
            project_terms(load_json(proj), terms, "project")
            notes.append("project values from %s" % os.path.basename(proj))
        else:
            notes.append("no wp2next.json found: project values NOT checked (pass --project)")
    if not args.no_user_config:
        upath = os.path.abspath(os.path.expanduser(args.user_config)) if args.user_config else user_config_path()
        if os.path.isfile(upath):
            user_terms(load_json(upath), terms)
            notes.append("user config identifiers checked")
        elif args.user_config:
            die("user config not found: %s" % upath)
    extras = list(args.extra)
    if args.extra_file:
        try:
            with open(args.extra_file, "r", encoding="utf-8") as fh:
                extras += [l.strip() for l in fh if l.strip() and not l.lstrip().startswith("#")]
        except OSError as exc:
            die("cannot read %s: %s" % (args.extra_file, exc))
    for t in extras:
        t = t.strip()
        if len(t) < MIN_TERM:
            notes.append("extra term shorter than %d characters ignored" % MIN_TERM)
            continue
        terms.setdefault(t.lower(), (t, "extra", "<redacted>"))
    allow = {a.lower() for a in args.allow if a}
    for a in allow:
        terms.pop(a, None)

    term_res = build_term_regex(terms)
    files = list(iter_files(args.paths))
    if args.redact and len(files) != 1:
        die("--redact takes exactly one input file (or -)")

    findings, skipped, scanned = [], [], 0
    for path in files:
        text = read_text(path)
        if text is None:
            skipped.append(path)
            continue
        scanned += 1
        found = scan_text(text, "<stdin>" if path == "-" else path, term_res, allow)
        findings.extend(sorted(found, key=lambda f: (f.line, f.col)))
        if args.redact:
            sys.stdout.write(redact(text, found))

    report = sys.stderr if args.redact else sys.stdout
    if args.json:
        json.dump({"clean": not findings, "scanned": scanned, "skipped": skipped, "notes": notes,
                   "findings": [f.as_dict() for f in findings]}, report, indent=2)
        report.write("\n")
    else:
        for f in findings:
            report.write("%s:%d:%d  %-10s %-14s %s\n" % (f.path, f.line, f.col, f.category,
                                                         mask(f.value, f.category), f.detail))
        for n in notes:
            report.write("note: %s\n" % n)
        if skipped:
            report.write("note: skipped %d binary or oversized file(s)\n" % len(skipped))
        if findings:
            report.write("FAIL: %d finding(s) in %d file(s). Replace them with placeholders "
                         "({DOMAIN}, {CODE}, GTM-XXXXXXX, <email>, ~/...) and run again.\n"
                         % (len(findings), len({f.path for f in findings})))
        else:
            report.write("OK: %d file(s) scanned, nothing identifying found.\n" % scanned)
    return 1 if findings else 0


if __name__ == "__main__":
    sys.exit(main())
