#!/usr/bin/env python3
"""wp2next config helper. Python 3.9+, standard library only.

Two files, no secrets in either:
  user config     ${WP2NEXT_CONFIG:-${XDG_CONFIG_HOME:-~/.config}/wp2next/config.json}
  project config  <repo>/wp2next.json (found by walking up from the current directory)
Precedence when reading: project > user > built-in default (objects are deep-merged).

Usage:
  config.py path [--project [FILE]]
  config.py show [--scope merged|user|project|defaults] [--project [FILE]] [--expand]
  config.py get KEY [--scope ...] [--project [FILE]] [--expand] [--code CODE]
  config.py set KEY VALUE [--project [FILE]] [--merge] [--force]
  config.py unset KEY [--project [FILE]]
  config.py validate [--project [FILE]] [--user-only]
  config.py init-project FILE|DIR --code CODE [--display-name NAME] [--domain DOMAIN]
                                  [--local-slug SLUG] [--mode MODE] [--legacy] [--repo NAME]
                                  [--vercel-project NAME] [--studio-host NAME] [--force]
  config.py forms-config [--project [FILE]] [--out FILE | --check FILE]

KEY is dotted, e.g. vercel.team or phases.3. VALUE is parsed as JSON when it
parses (true, 3, ["a"], {"k":1}, "quoted"), otherwise it is stored as a string.
Exit codes: 0 ok, 1 validation failed or key missing, 2 usage error.
"""

import argparse
import copy
import importlib.util
import json
import os
import re
import sys
import tempfile

PROJECT_FILE = "wp2next.json"
SCHEMA_VERSION = 1

# --------------------------------------------------------------------------------------
# Built-in defaults (user-config shape). "" means "not set yet; init asks".
# --------------------------------------------------------------------------------------
DEFAULTS = {
    "version": SCHEMA_VERSION,
    "profile": {"role": "", "orgName": "", "defaultDisplaySuffix": ""},
    "paths": {"reposDir": "~/Sites", "localSitesDir": "~/Local Sites"},
    "naming": {
        "repo": "{code}-site",
        "vercelProject": "{code}-web",
        "sanityProject": "{code}",
        "studioHost": "{code}",
    },
    "github": {"ownerType": "org", "owner": "", "visibility": "private"},
    "vercel": {"team": "", "plan": "pro"},
    "sanity": {"org": "", "plan": "free"},
    "ownership": "client-owned",
    "secrets": {"backend": "dotenv", "account": "", "namespace": "wp2next/{code}"},
    # Ordered delivery destinations. Resend (email) first = the safety net; CRMs after it.
    # `forms.provider` (one value) is the pre-2.0 key: it is migrated to this list on read and on validate.
    "forms": {"destinations": ["resend"]},
    "tracking": {
        # The Google stack is the recommended default; the interview proposes it and the user confirms.
        "analytics": "ga4",
        "tagManager": "gtm",
        "searchConsole": {"google": True, "bing": True},
        "defaultExtraTags": [],
        "consent": "us-only",
        "cmp": {"provider": "", "id": "", "googleCertified": False, "detectedFromWp": ""},
    },
    "parity": {"defaultMode": "pixel"},
    "quality": {"wcag": "2.2-AA", "useImpeccable": True},
    "agent": {"primary": ""},
    # Companion skills wp2next loads (references/companions.md); `init` offers installs, `doctor` checks.
    "companions": {"installed": [], "autoOffer": True},
    # How this skill was installed; `update` / `uninstall` detect it and record it here.
    "install": {"method": "unknown"},
    # Unlinked internal routes. "auto" = on in development and preview, off in production
    # (env WP2NEXT_BRAND_ROUTE / WP2NEXT_COMPONENTS_ROUTE override per environment).
    "routes": {"brand": "auto", "components": "auto"},
    # Brand package + private /brand/ guide (references/brand.md). guide=false keeps the package only.
    "brand": {"guide": True},
    # SEO/AEO choices (references/commands/seo.md). aiCrawlers is the user's policy, never decided for them.
    "seo": {"aiCrawlers": "undecided", "llmsTxt": False, "indexNow": False},
    # Completion report (references/commands/report.md). endpoint "" = GitHub issue; an https URL = POST there.
    "report": {"endpoint": ""},
}

SKILL_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def skill_version():
    """metadata.version from SKILL.md (CHANGELOG.md is authoritative; the two must match)."""
    try:
        with open(os.path.join(SKILL_DIR, "SKILL.md"), "r", encoding="utf-8") as fh:
            head = fh.read(4000)
    except OSError:
        return ""
    m = re.search(r"^\s*version:\s*[\"']?(\d+\.\d+\.\d+[0-9A-Za-z.+-]*)", head, re.M)
    return m.group(1) if m else ""

# --------------------------------------------------------------------------------------
# Schema. Each leaf: (type(s), enum or None). "" is always accepted for enum strings
# (meaning "unset"). Unknown keys produce warnings, not errors, so newer files still load.
# --------------------------------------------------------------------------------------
STR = (str,)
BOOL = (bool,)
INT = (int,)
LIST = (list,)
DICT = (dict,)

ROLES = ["freelancer", "agency", "in-house", "site-owner"]
OWNER_TYPES = ["personal", "org"]
VISIBILITY = ["private", "public", "internal"]
VERCEL_PLANS = ["hobby", "pro", "enterprise"]
SANITY_PLANS = ["free", "growth", "enterprise"]
OWNERSHIP = ["client-owned", "maker-owned-transfer-later", "maker-owned"]
SECRET_BACKENDS = ["1password", "keeper", "bitwarden", "doppler", "infisical", "keychain", "vercel", "dotenv"]
# Form delivery destinations (references/forms.md). Safety nets deliver the whole message; CRMs are copies.
FORM_DESTINATIONS = ["resend", "hubspot", "monday", "webhook"]
SAFETY_NETS = ["resend", "webhook"]
FORMS_PROVIDERS = FORM_DESTINATIONS            # the deprecated forms.provider accepts the same names
HUBSPOT_MODES = ["form", "crm"]
MONDAY_COLUMN_TYPES = ["email", "phone", "long_text", "text", "status", "dropdown", "link", "date", "numbers"]
FORM_KEY_RE = re.compile(r"^(\*|[a-z][a-z0-9_-]{0,39})$")
GUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
DIGITS_RE = re.compile(r"^\d+$")
COUNTRY_RE = re.compile(r"^[A-Z]{2}$")
ROUTE_SWITCH = ["auto", "on", "off"]
AI_CRAWLERS = ["allow-all", "search-only", "block-all", "undecided"]
BRAND_STATUS = ["proposed", "approved", "released"]
EDITION_RE = re.compile(r"^\d+\.\d+(?:\.\d+)?$")
INSTALL_METHODS = ["plugin", "skills-cli", "git", "copy", "unknown"]
SEMVER_RE = re.compile(r"^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$")
DATE_OR_TS_RE = re.compile(r"^\d{4}-\d{2}-\d{2}(?:[T ][0-9:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$")
URL_RE = re.compile(r"^https://\S+$")
CONSENT = ["us-only", "consent-mode-v2", "cmp"]
MODES = ["pixel", "faithful", "facelift"]
WCAG = ["2.1-AA", "2.2-AA", "2.2-AAA"]
AGENTS = ["claude-code", "codex", "cursor", "other"]
PHASE_STATES = ["done", "in-progress", "todo"]
ANALYTICS = ["ga4", "hubspot", "plausible", "fathom", "matomo", "posthog", "vercel-analytics", "none"]
TAG_MANAGERS = ["gtm", "none"]
CMP_PROVIDERS = ["termly", "cookieyes", "cookiebot", "usercentrics", "onetrust", "osano", "iubenda", "enzuzo",
                 "other", "none"]
INDUSTRIES = ["health", "legal", "finance", "real-estate", "alcohol-cannabis", "education", "nonprofit", "kids",
              "none"]
# Audience regions for compliance. "us" = US visitors in general; "us-ca", "us-co"... = specific states.
REGIONS = ["us", "eu-uk", "canada", "other"]
REGION_STATE_RE = re.compile(r"^us-[a-z]{2}$")
HANDOFF_STATUS = ["not-started", "in-progress", "done"]
REPORT_STATUS = ["not-asked", "declined", "sent", "pending"]
REPORT_MODES = ["anonymous", "showcase"]
REPORT_SOURCE_TYPES = ["gutenberg", "php-templates", "block-theme", "elementor", "divi", "wpbakery",
                       "beaver-builder", "bricks", "oxygen", "avada", "other"]
# https only; plain http just for a local test server.
ENDPOINT_URL_RE = re.compile(r"^(https://\S+|http://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(/\S*)?)$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
LEAD_PARAM_RE = re.compile(r"^[a-z][a-z0-9_]{0,39}$")
# Values that are public IDs and must stay strings (a JSON number would break gtm-container.py).
STRING_ID_KEYS = ("tracking.gtm", "tracking.ga4", "tracking.cmp.id")
# Tag keys and aliases. ONE table for both scripts: read from references/gtm-container.py (VENDORS,
# DIRECT, GOOGLE_ADS_KEYS); the copy below is only a fallback when that file can't be loaded.
_FALLBACK_GTM_TAGS = {
    "google-ads": ["ads", "adwords", "googleads"], "meta": ["facebook", "fb", "meta-pixel"],
    "linkedin": ["linkedin-insight", "li"], "microsoft-ads": ["uet", "bing", "bing-ads", "microsoft"],
    "clarity": ["ms-clarity"], "hotjar": [], "tiktok": ["tiktok-pixel"], "callrail": ["call-rail", "dni"],
    "pinterest": ["pinterest-tag"], "reddit": ["reddit-pixel"], "x": ["twitter", "x-pixel", "twitter-pixel"],
    "snap": ["snapchat"], "hubspot": ["hs"],
}
_FALLBACK_PROVIDER_TAGS = {
    "plausible": ["plausible-analytics"], "fathom": ["fathom-analytics", "usefathom"], "matomo": ["piwik"],
    "posthog": [], "vercel-analytics": ["vercel"],
}


def _load_tag_tables():
    path = os.path.join(SKILL_DIR, "references", "gtm-container.py")
    try:
        spec = importlib.util.spec_from_file_location("wp2next_gtm_container", path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)          # guarded by __main__; defines tables only
        gtm = {k: list(v.get("aliases", [])) for k, v in mod.VENDORS.items()}
        gtm["google-ads"] = sorted(set(mod.GOOGLE_ADS_KEYS) - {"google-ads"})
        prov = {k: list(v.get("aliases", [])) for k, v in mod.DIRECT.items()}
        return gtm, prov
    except Exception:                         # missing or broken file: fall back, never crash config.py
        return _FALLBACK_GTM_TAGS, _FALLBACK_PROVIDER_TAGS


_GTM, _PROV = _load_tag_tables()
GTM_TAGS = sorted(_GTM)
# Analytics tools loaded directly by the site code; their public IDs also live in tracking.tags.<key>
# (references/analytics-providers.md).
PROVIDER_TAGS = sorted(_PROV)
KNOWN_TAGS = GTM_TAGS + PROVIDER_TAGS
# Without a tag manager the code can load only these directly; other ad pixels need GTM.
DIRECT_OK_TAGS = ["google-ads", "hubspot", "clarity"] + PROVIDER_TAGS
TAG_ALIASES = {a: k for table in (_GTM, _PROV) for k, al in table.items() for a in al if a != k}


def canonical_tag(key):
    k = str(key).strip().lower()
    return TAG_ALIASES.get(k, k)


def tag_warning(where, key):
    if key in KNOWN_TAGS:
        return None
    if str(key).strip().lower() in TAG_ALIASES:
        return "%s: %r is an alias; prefer %r" % (where, key, canonical_tag(key))
    return ("%s: %r is not a built-in tag (%s). gtm-container.py skips it with a warning and lists it in "
            "docs/analytics/README.md under \"Set up by hand\"" % (where, key, ", ".join(KNOWN_TAGS)))

USER_SCHEMA = {
    "version": (INT, [SCHEMA_VERSION]),
    "profile.role": (STR, ROLES),
    "profile.orgName": (STR, None),
    "profile.defaultDisplaySuffix": (STR, None),
    "paths.reposDir": (STR, None),
    "paths.localSitesDir": (STR, None),
    "naming.repo": (STR, None),
    "naming.vercelProject": (STR, None),
    "naming.sanityProject": (STR, None),
    "naming.studioHost": (STR, None),
    "github.ownerType": (STR, OWNER_TYPES),
    "github.owner": (STR, None),
    "github.visibility": (STR, VISIBILITY),
    "vercel.team": (STR, None),
    "vercel.plan": (STR, VERCEL_PLANS),
    "sanity.org": (STR, None),
    "sanity.plan": (STR, SANITY_PLANS),
    "ownership": (STR, OWNERSHIP),
    "secrets.backend": (STR, SECRET_BACKENDS),
    "secrets.account": (STR, None),
    "secrets.namespace": (STR, None),
    # Optional per-backend settings read by scripts/secrets.py (names and IDs, never values).
    "secrets.vault": (STR, None),
    "secrets.environmentId": (STR, None),
    "secrets.project": (STR, None),
    "secrets.config": (STR, None),
    "secrets.env": (STR, None),
    "secrets.record": (STR, None),
    "forms.destinations": (LIST, FORM_DESTINATIONS),
    # Deprecated (pre-2.0, one value or a list): migrated to forms.destinations.
    "forms.provider": ((str, list), FORMS_PROVIDERS),
    "forms.monday.defaultCountry": (STR, None),
    "routes.brand": (STR, ROUTE_SWITCH),
    "routes.components": (STR, ROUTE_SWITCH),
    "brand.guide": (BOOL, None),
    "seo.aiCrawlers": (STR, AI_CRAWLERS),
    "seo.llmsTxt": (BOOL, None),
    "seo.indexNow": (BOOL, None),
    "tracking.analytics": ((str, list), ANALYTICS),
    "tracking.tagManager": (STR, TAG_MANAGERS),
    "tracking.searchConsole": (DICT, None),
    "tracking.searchConsole.google": (BOOL, None),
    "tracking.searchConsole.bing": (BOOL, None),
    "tracking.defaultExtraTags": (LIST, None),
    "tracking.consent": (STR, CONSENT),
    # Object {provider, id, googleCertified, detectedFromWp}. A plain string (v1 files) is still read as the provider.
    "tracking.cmp": ((dict, str), None),
    "tracking.cmp.provider": (STR, CMP_PROVIDERS),
    "tracking.cmp.id": (STR, None),
    "tracking.cmp.googleCertified": (BOOL, None),
    "tracking.cmp.detectedFromWp": (STR, None),
    "parity.defaultMode": (STR, MODES),
    "quality.wcag": (STR, WCAG),
    "quality.useImpeccable": (BOOL, None),
    "agent.primary": (STR, AGENTS),
    "companions": (DICT, None),
    "companions.installed": (LIST, None),
    "companions.autoOffer": (BOOL, None),
    "install": (DICT, None),
    "install.method": (STR, INSTALL_METHODS),
    "report": (DICT, None),
    "report.endpoint": (STR, None),
}

PROJECT_SCHEMA = dict(USER_SCHEMA)
PROJECT_SCHEMA.update({
    "code": (STR, None),
    "displayName": (STR, None),
    "domain": (STR, None),
    "localSlug": (STR, None),
    "repo": (STR, None),
    "vercelProject": (STR, None),
    "studioHost": (STR, None),
    "sanity.projectId": (STR, None),
    "sanity.dataset": (STR, None),
    "mode": (STR, MODES),
    "breakpoint": ((int, type(None)), None),
    "forms.source": (STR, None),
    "forms.recipients": (LIST, None),
    "forms.hubspot.forms": (DICT, None),
    "forms.monday.boards": (DICT, None),
    "brand.slug": (STR, None),
    "brand.edition": (STR, None),
    "brand.status": (STR, BRAND_STATUS),
    "brand.signedOff": ((dict, type(None)), None),
    "brand.signedOff.date": (STR, None),
    "brand.signedOff.by": (STR, None),
    "seo.lastParity": (STR, None),
    "seo.lastAudit": (STR, None),
    "content.voiceGuide": (STR, None),
    "content.lastAudit": (STR, None),
    "tracking.gtm": (STR, None),
    "tracking.ga4": (STR, None),
    "tracking.gscProperty": (STR, None),
    "tracking.tags": (DICT, None),
    "tracking.leadParams": (LIST, None),
    "compliance.industry": (LIST, None),
    "compliance.regions": (LIST, None),
    "compliance.lastScan": (STR, None),
    "handoff.status": (STR, HANDOFF_STATUS),
    "handoff.supportUntil": (STR, None),
    "handoff.checklist": (DICT, None),
    "phases": (DICT, None),
    "departures": (LIST, None),
    # Lifecycle (spec §9d): which wp2next built/upgraded the project, parity sign-off, last runs.
    "wp2next.version": (STR, None),
    "parity.signedOff": ((dict, type(None)), None),
    "parity.signedOff.date": (STR, None),
    "parity.signedOff.by": (STR, None),
    "lighthouse.lastRun": (STR, None),
    "status.dashboardUrl": (STR, None),
    "optimize.lastRun": (STR, None),
    # Opt-in completion count (references/commands/report.md). Asked once, after phase 12.
    "report.status": (STR, REPORT_STATUS),
    "report.mode": (STR, REPORT_MODES),
    "report.id": (STR, None),
    "report.sentAt": (STR, None),
    "report.issueUrl": (STR, None),
    "report.sourceType": (STR, REPORT_SOURCE_TYPES),
})

PATTERNS = {
    "code": (re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$"), "lowercase letters, digits and dashes, max 40"),
    "tracking.gtm": (re.compile(r"^GTM-[A-Z0-9]{4,12}$"), "GTM-XXXXXXX"),
    "tracking.ga4": (re.compile(r"^G-[A-Z0-9]{4,14}$"), "G-XXXXXXXXXX"),
    "domain": (re.compile(r"^(?!https?://)[a-z0-9.-]+\.[a-z]{2,}$", re.I), "bare host like example.com (no https://)"),
    "compliance.lastScan": (DATE_RE, "YYYY-MM-DD"),
    "handoff.supportUntil": (DATE_RE, "YYYY-MM-DD"),
    "wp2next.version": (SEMVER_RE, "a version like 2.0.0"),
    "parity.signedOff.date": (DATE_RE, "YYYY-MM-DD"),
    "lighthouse.lastRun": (DATE_OR_TS_RE, "YYYY-MM-DD or an ISO timestamp"),
    "optimize.lastRun": (DATE_OR_TS_RE, "YYYY-MM-DD or an ISO timestamp"),
    "status.dashboardUrl": (URL_RE, "an https:// URL"),
    "forms.monday.defaultCountry": (COUNTRY_RE, "a two-letter country code like US"),
    "brand.slug": (re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$"), "lowercase letters, digits and dashes"),
    "brand.edition": (EDITION_RE, "a version like 1.0 or 1.0.0"),
    "brand.signedOff.date": (DATE_RE, "YYYY-MM-DD"),
    "seo.lastParity": (DATE_OR_TS_RE, "YYYY-MM-DD or an ISO timestamp"),
    "seo.lastAudit": (DATE_OR_TS_RE, "YYYY-MM-DD or an ISO timestamp"),
    "content.lastAudit": (DATE_OR_TS_RE, "YYYY-MM-DD or an ISO timestamp"),
    "report.endpoint": (ENDPOINT_URL_RE, "an https:// URL"),
    "report.id": (GUID_RE, "a UUID (report.py writes it)"),
    "report.sentAt": (DATE_OR_TS_RE, "YYYY-MM-DD or an ISO timestamp"),
    "report.issueUrl": (URL_RE, "an https:// URL"),
}

# Settings that identify ONE site's store. In the user config they would make every site share one store.
PER_SITE_SECRET_KEYS = ("secrets.record", "secrets.project", "secrets.config", "secrets.env", "secrets.environmentId")

# Things that look like secrets. Values are never printed, only the key path.
SECRET_KEY_RE = re.compile(r"(token|password|passwd|secret|api[_-]?key|private[_-]?key|webhook[_-]?url)", re.I)
SECRET_VALUE_RE = re.compile(
    r"^(ghp_|gho_|ghs_|github_pat_|sk-|sk_live_|sk_test_|re_[A-Za-z0-9]{8,}|xox[abp]-|AKIA[0-9A-Z]{12}|ops_|dp\.st\.)"
)
# Token formats searched for ANYWHERE inside a string (also inside free-form maps and lists, e.g. a
# handoff note). Same families as scripts/scrub-check.py SECRET_PATTERNS, plus HubSpot service keys.
SECRET_TEXT_RES = [re.compile(p) for p in (
    r"\bgh[pousr]_[A-Za-z0-9]{20,}", r"\bgithub_pat_[A-Za-z0-9_]{20,}", r"\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{10,}",
    r"\bwhsec_[A-Za-z0-9+/=]{16,}", r"\bsk-[A-Za-z0-9_-]{20,}", r"\bre_[A-Za-z0-9_]{16,}",
    r"\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}", r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b",
    r"\bxox[abprs]-[A-Za-z0-9-]{10,}", r"https://hooks\.slack\.com/services/[A-Za-z0-9/]{20,}",
    r"\bAIza[0-9A-Za-z_-]{35}\b", r"\bops_[A-Za-z0-9_-]{20,}", r"\bdp\.(?:st|pt|sa|ct|scim|audit)\.[A-Za-z0-9_.-]{20,}",
    r"\bpat-[a-z]{2}\d-[0-9a-f-]{20,}", r"-----BEGIN [A-Z ]*PRIVATE KEY-----",
)]
TOKENISH_RE = re.compile(r"^\S{16,}$")
# Key names that contain "secret" but hold names, not values.
SECRET_KEY_ALLOW = {"secrets", "backend", "account", "namespace", "secretsNamespace"}
# Free-form maps: their own keys are labels chosen by people or tools, so a key that merely sounds
# like a secret ("tokenRotation": "done") is only flagged when its value also looks like a token.
FREE_MAPS = ("phases", "tracking.tags", "forms.recipients", "departures", "tracking.defaultExtraTags",
             "handoff.checklist", "forms.hubspot.forms", "forms.monday.boards")


# --------------------------------------------------------------------------------------
# Paths and IO
# --------------------------------------------------------------------------------------
def user_config_path():
    override = os.environ.get("WP2NEXT_CONFIG")
    if override:
        return os.path.abspath(os.path.expanduser(override))
    base = os.environ.get("XDG_CONFIG_HOME") or os.path.join(os.path.expanduser("~"), ".config")
    return os.path.join(base, "wp2next", "config.json")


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


def resolve_project(arg, must_exist=True):
    """arg: None (not requested), True (auto-discover), or a path."""
    if arg is None:
        return None
    if arg is True:
        found = find_project_file()
        if found is None and must_exist:
            die("no %s found in this directory or any parent; pass --project FILE" % PROJECT_FILE, 1)
        return found
    path = os.path.abspath(os.path.expanduser(arg))
    if os.path.isdir(path):
        path = os.path.join(path, PROJECT_FILE)
    if must_exist and not os.path.isfile(path):
        die("project file not found: %s" % path, 1)
    return path


def load_json(path):
    if not path or not os.path.isfile(path):
        return None
    try:
        with open(path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
    except ValueError as exc:
        die("%s is not valid JSON: %s" % (path, exc), 1)
    if not isinstance(data, dict):
        die("%s must contain a JSON object" % path, 1)
    return data


def write_json(path, data):
    d = os.path.dirname(path)
    try:
        if d:
            os.makedirs(d, exist_ok=True)
        fd, tmp = tempfile.mkstemp(prefix=".wp2next-", suffix=".json", dir=d or ".")
    except OSError as exc:
        die("cannot write %s: %s. Check the folder exists and is writable (or set WP2NEXT_CONFIG / "
            "XDG_CONFIG_HOME to a writable place)" % (path, exc.strerror or exc), 1)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=2, ensure_ascii=False)
            fh.write("\n")
        if os.path.exists(path):
            os.chmod(tmp, os.stat(path).st_mode & 0o777)
        else:
            os.chmod(tmp, 0o644)
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def die(msg, code=2):
    sys.stderr.write("config.py: %s\n" % msg)
    sys.exit(code)


# --------------------------------------------------------------------------------------
# Dict helpers
# --------------------------------------------------------------------------------------
def deep_merge(base, over):
    out = copy.deepcopy(base)
    for k, v in over.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = deep_merge(out[k], v)
        else:
            out[k] = copy.deepcopy(v)
    return out


_MISSING = object()


def split_key(key):
    if not key or key.startswith(".") or key.endswith(".") or ".." in key:
        die("bad key %r (use dotted form like vercel.team)" % key)
    return key.split(".")


def dget(data, key):
    cur = data
    for part in split_key(key):
        if isinstance(cur, dict) and part in cur:
            cur = cur[part]
        elif isinstance(cur, list) and part.isdigit() and int(part) < len(cur):
            cur = cur[int(part)]
        else:
            return _MISSING
    return cur


def dset(data, key, value, merge=False):
    parts = split_key(key)
    cur = data
    for part in parts[:-1]:
        nxt = cur.get(part)
        if not isinstance(nxt, dict):
            nxt = {}
            cur[part] = nxt
        cur = nxt
    last = parts[-1]
    if merge and isinstance(value, dict) and isinstance(cur.get(last), dict):
        cur[last] = deep_merge(cur[last], value)
    else:
        cur[last] = value


def dunset(data, key):
    parts = split_key(key)
    cur = data
    for part in parts[:-1]:
        cur = cur.get(part) if isinstance(cur, dict) else None
        if cur is None:
            return False
    if isinstance(cur, dict) and parts[-1] in cur:
        del cur[parts[-1]]
        return True
    return False


def leaves(data, prefix=""):
    for k, v in data.items():
        path = "%s.%s" % (prefix, k) if prefix else k
        if isinstance(v, dict) and v:
            # phases / tags / recipients are free-form maps: report them as one leaf too
            yield path, v
            for item in leaves(v, path):
                yield item
        else:
            yield path, v


def parse_value(raw):
    try:
        return json.loads(raw)
    except ValueError:
        return raw


def _num_to_str(v):
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return str(v)
    return v


def coerce_ids(key, value):
    """Public IDs are strings. `set tracking.tags.meta.id 1234567890` parses as a JSON number, which
    breaks gtm-container.py, so numbers under tracking.tags / tracking.gtm / tracking.ga4 /
    tracking.cmp.id become strings. Booleans (e.g. remarketing: true) are kept."""
    if key in STRING_ID_KEYS:
        return _num_to_str(value)
    if key == "tracking.cmp" and isinstance(value, dict) and "id" in value:
        value = dict(value, id=_num_to_str(value["id"]))
    if key == "tracking.tags" and isinstance(value, dict):
        # same as tracking.tags.<key>: a bare ID becomes {"id": "..."}
        return {k: coerce_ids("tracking.tags." + k, v) for k, v in value.items()}
    if key.startswith("tracking.tags."):
        depth = key.count(".")
        if depth == 2:                      # tracking.tags.<key> = {...} or a bare ID
            if isinstance(value, dict):
                return {fk: _num_to_str(fv) for fk, fv in value.items()}
            return {"id": _num_to_str(value)} if isinstance(value, (str, int, float)) and not isinstance(
                value, bool) else value
        return _num_to_str(value)           # tracking.tags.<key>.<field>
    if key == "tracking" and isinstance(value, dict):
        out = dict(value)
        for k in ("gtm", "ga4"):
            if k in out:
                out[k] = _num_to_str(out[k])
        if isinstance(out.get("tags"), dict):
            out["tags"] = coerce_ids("tracking.tags", out["tags"])
        if isinstance(out.get("cmp"), dict):
            out["cmp"] = coerce_ids("tracking.cmp", out["cmp"])
        return out
    return value


def expand(value, code):
    if not code:
        return value
    if isinstance(value, str):
        return value.replace("{code}", code)
    if isinstance(value, list):
        return [expand(v, code) for v in value]
    if isinstance(value, dict):
        return {k: expand(v, code) for k, v in value.items()}
    return value


def expand_home(value):
    """A leading ~ in paths.* values becomes the home folder, so every consumer (PowerShell,
    quoted bash arguments, Python) gets an absolute path."""
    if isinstance(value, str):
        return os.path.expanduser(value) if value.startswith("~") else value
    if isinstance(value, list):
        return [expand_home(v) for v in value]
    if isinstance(value, dict):
        return {k: expand_home(v) for k, v in value.items()}
    return value


def mask_secrets(data, base=""):
    """Return a copy with secret-looking values replaced; used by show/get."""
    def walk(node, prefix):
        if isinstance(node, dict):
            return {k: walk(v, "%s.%s" % (prefix, k) if prefix else k) for k, v in node.items()}
        if isinstance(node, list):
            return [walk(v, "%s.%d" % (prefix, i) if prefix else str(i)) for i, v in enumerate(node)]
        if isinstance(node, str) and node and looks_secret(prefix, node):
            return "***redacted***"
        return node
    return walk(data, base)


def looks_secret(path, value):
    if not isinstance(value, str) or not value:
        return False
    if any(rx.search(value) for rx in SECRET_TEXT_RES):
        return True
    last = path.split(".")[-1]
    if last in SECRET_KEY_ALLOW:
        return False
    in_free_map = any(path == m or path.startswith(m + ".") for m in FREE_MAPS)
    if SECRET_KEY_RE.search(last) and not value.startswith(("op://", "keeper://", "pass://", "dl://")):
        if not in_free_map or TOKENISH_RE.match(value):
            return True
    return bool(SECRET_VALUE_RE.match(value))


def secret_paths(node, path=""):
    """Every string inside node (dicts AND lists, any depth) that looks like a secret. Paths only."""
    if isinstance(node, dict):
        for k, v in node.items():
            for hit in secret_paths(v, "%s.%s" % (path, k) if path else str(k)):
                yield hit
    elif isinstance(node, list):
        for i, v in enumerate(node):
            for hit in secret_paths(v, "%s.%d" % (path, i) if path else str(i)):
                yield hit
    elif looks_secret(path, node):
        yield path


# --------------------------------------------------------------------------------------
# Validation
# --------------------------------------------------------------------------------------
def schema_parents(schema):
    parents = set()
    for key in schema:
        parts = key.split(".")
        for i in range(1, len(parts)):
            parents.add(".".join(parts[:i]))
    return parents


def validate(data, schema, label):
    errors, warnings = [], []
    parents = schema_parents(schema)
    # Secrets first, over EVERYTHING (free-form maps and lists included); values are never printed.
    secret_hits = sorted(set(secret_paths(data)))
    for path in secret_hits:
        errors.append("%s: looks like a secret. Secrets never go in config; use scripts/secrets.py put" % path)

    for path, value in leaves(data):
        if any(path.startswith(m + ".") for m in FREE_MAPS):
            continue
        if path in secret_hits:
            continue
        if path in schema:
            types, enum = schema[path]
            # bool is a subclass of int: reject True where an int is expected
            if isinstance(value, bool) and bool not in types:
                errors.append("%s: expected %s, got boolean" % (path, "/".join(t.__name__ for t in types)))
                continue
            if not isinstance(value, types):
                errors.append("%s: expected %s, got %s" % (
                    path, "/".join(t.__name__ for t in types), type(value).__name__))
                continue
            if enum is not None and isinstance(value, list):
                # list-valued enums (tracking.analytics hybrids): every entry must be allowed
                bad = [v for v in value if not isinstance(v, str) or v not in enum]
                if bad:
                    errors.append("%s: %r not allowed; use %s" % (path, bad, ", ".join(enum)))
                elif len(value) > 1 and "none" in value:
                    errors.append("%s: \"none\" cannot be combined with other values" % path)
                continue
            if enum is not None and value != "" and value not in enum:
                errors.append("%s: %r is not one of %s" % (path, value, ", ".join(str(e) for e in enum)))
                continue
            if path in PATTERNS and isinstance(value, str) and value:
                rx, hint = PATTERNS[path]
                if not rx.match(value):
                    errors.append("%s: %r should look like %s" % (path, value, hint))
        elif path in parents:
            if not isinstance(value, dict):
                errors.append("%s: expected an object" % path)
        elif path == "naming.secretsNamespace":
            warnings.append("naming.secretsNamespace is no longer used; set secrets.namespace instead "
                            "(init-project still falls back to it when secrets.namespace is unset)")
        else:
            warnings.append("%s: unknown key (ignored)" % path)

    is_user = schema is USER_SCHEMA
    if is_user:
        for k in PER_SITE_SECRET_KEYS:
            if dget(data, k) not in (_MISSING, "", None):
                warnings.append("%s is per site: set it with --project in wp2next.json, not in the user config "
                                "(otherwise every site shares one store)" % k)

    cmp = dget(data, "tracking.cmp")
    if isinstance(cmp, str) and cmp:
        warnings.append("tracking.cmp: plain text is the old format; use an object, e.g. "
                        "'{\"provider\": \"%s\"}'" % cmp.lower())
    consent = dget(data, "tracking.consent")
    provider = cmp.get("provider") if isinstance(cmp, dict) else cmp
    if consent in ("consent-mode-v2", "cmp") and provider in (_MISSING, None, "", "none"):
        warnings.append("tracking.consent is %s but no consent platform is chosen (tracking.cmp.provider); "
                        "pick one before launch" % consent)
    regions = dget(data, "compliance.regions")
    if isinstance(regions, list) and "eu-uk" in regions and consent == "us-only":
        warnings.append("compliance.regions includes eu-uk but tracking.consent is us-only; "
                        "EEA/UK/Swiss visitors need consent-mode-v2 and a CMP")
    tm = dget(data, "tracking.tagManager")
    tags_now = dget(data, "tracking.tags")
    if tm == "none" and isinstance(tags_now, dict):
        gtm_only = sorted(k for k in tags_now if canonical_tag(k) not in DIRECT_OK_TAGS)
        if gtm_only:
            warnings.append("tracking.tagManager is none, so tracking.tags %s are not loaded (they need GTM); "
                            "set tagManager to gtm or remove them" % ", ".join(gtm_only))

    # free-form maps
    tags_default = dget(data, "tracking.defaultExtraTags")
    if isinstance(tags_default, list):
        for t in tags_default:
            if not isinstance(t, str):
                errors.append("tracking.defaultExtraTags: entries must be strings")
            elif tag_warning("tracking.defaultExtraTags", t):
                warnings.append(tag_warning("tracking.defaultExtraTags", t))
    tags = dget(data, "tracking.tags")
    if isinstance(tags, dict):
        seen = {}
        for k in tags:
            seen.setdefault(canonical_tag(k), []).append(k)
        for canon, keys in sorted(seen.items()):
            if len(keys) > 1:
                ids = {str(tags[x].get("id")) for x in keys if isinstance(tags[x], dict) and tags[x].get("id")}
                msg = ("tracking.tags: %s all mean %r; keep one key (gtm-container.py would use only one of them)"
                       % (", ".join(sorted(keys)), canon))
                (errors if len(ids) > 1 else warnings).append(msg + (" and their IDs differ" if len(ids) > 1 else ""))
        for k, v in tags.items():
            if tag_warning("tracking.tags", k):
                warnings.append(tag_warning("tracking.tags", k))
            if not isinstance(v, dict):
                errors.append("tracking.tags.%s: expected an object like {\"id\": \"...\"}" % k)
                continue
            if "id" in v and not isinstance(v["id"], str):
                errors.append("tracking.tags.%s.id: must be a string (quote numeric IDs; \"\" = not known yet)" % k)
            for fk, fv in v.items():
                if fk != "id" and not isinstance(fv, (str, bool)):
                    errors.append("tracking.tags.%s.%s: must be a string or true/false" % (k, fk))
                if looks_secret("tracking.tags.%s.%s" % (k, fk), fv):
                    errors.append("tracking.tags.%s.%s: looks like a secret" % (k, fk))
    lead = dget(data, "tracking.leadParams")
    if isinstance(lead, list):
        for x in lead:
            if not (isinstance(x, str) and LEAD_PARAM_RE.match(x)):
                errors.append("tracking.leadParams: %r must be a lower_snake_case string" % (x,))
    sc = dget(data, "tracking.searchConsole")
    if isinstance(sc, dict):
        for k in sc:
            if k not in ("google", "bing"):
                warnings.append("tracking.searchConsole.%s: unknown key (use google, bing)" % k)
    ind = dget(data, "compliance.industry")
    if isinstance(ind, list):
        bad = [x for x in ind if x not in INDUSTRIES]
        if bad:
            errors.append("compliance.industry: %r not allowed; use %s" % (bad, ", ".join(INDUSTRIES)))
        elif len(ind) > 1 and "none" in ind:
            errors.append("compliance.industry: \"none\" cannot be combined with other values")
    if isinstance(regions, list):
        bad = [x for x in regions if not (x in REGIONS or (isinstance(x, str) and REGION_STATE_RE.match(x)))]
        if bad:
            errors.append("compliance.regions: %r not allowed; use %s or a US state like us-ca" % (
                bad, ", ".join(REGIONS)))
    e, w = validate_forms(data, is_project=schema is not USER_SCHEMA)
    errors += e
    warnings += w
    inst = dget(data, "companions.installed")
    if isinstance(inst, list) and not all(isinstance(x, str) and x for x in inst):
        errors.append("companions.installed: entries must be companion ids from references/companions.md "
                      "(non-empty strings)")
    bso = dget(data, "brand.signedOff")
    if isinstance(bso, dict) and not bso.get("date"):
        errors.append("brand.signedOff: needs a date (YYYY-MM-DD), or null when not signed off")
    so = dget(data, "parity.signedOff")
    if isinstance(so, dict):
        for k in so:
            if k not in ("date", "by"):
                warnings.append("parity.signedOff.%s: unknown key (use date, by)" % k)
        if not so.get("date"):
            errors.append("parity.signedOff: needs a date (YYYY-MM-DD), or null when not signed off")
    phases = dget(data, "phases")
    if isinstance(phases, dict):
        for k, v in phases.items():
            if not (k.isdigit() and 1 <= int(k) <= 12):
                errors.append("phases.%s: phase keys are \"1\" to \"12\"" % k)
            elif v not in PHASE_STATES:
                errors.append("phases.%s: %r is not one of %s" % (k, v, ", ".join(PHASE_STATES)))
    recips = dget(data, "forms.recipients")
    if isinstance(recips, list):
        for i, r in enumerate(recips):
            if not isinstance(r, (str, dict)):
                errors.append("forms.recipients.%d: expected an email string or {form, to[]} object" % i)
    deps = dget(data, "departures")
    if isinstance(deps, list):
        for i, d in enumerate(deps):
            if not isinstance(d, (str, dict)):
                errors.append("departures.%d: expected a string or object" % i)

    return ["%s: %s" % (label, e) for e in errors], ["%s: %s" % (label, w) for w in warnings]


def validate_forms(data, is_project):
    errors, warnings = [], []
    if dget(data, "forms.provider") not in (_MISSING, None) and dget(data, "forms.destinations") is _MISSING:
        warnings.append("forms.provider is the pre-2.0 key; run `config.py validate` to migrate it to "
                        "forms.destinations")
    fp = dget(data, "forms.provider")
    if isinstance(fp, list) and len(set(map(str, fp))) != len(fp):
        errors.append("forms.provider: list each destination once")
    dest = dget(data, "forms.destinations")
    if dest is _MISSING:
        dest = fp if isinstance(fp, list) else [fp] if isinstance(fp, str) and fp else _MISSING
    if isinstance(dest, list):
        if not dest:
            errors.append("forms.destinations: list at least one destination (recommended: [\"resend\"])")
        elif len(set(map(str, dest))) != len(dest):
            errors.append("forms.destinations: list each destination once")
        names = [d for d in dest if isinstance(d, str)]
        if names and not any(d in SAFETY_NETS for d in names):
            warnings.append("forms.destinations has no email or webhook: a failed CRM write then loses the lead "
                            "(the visitor gets an error and must retry). Put \"resend\" first")
        if "hubspot" in names:
            # The attribution (hubspotutk) warning needs tracking.* from every layer, so it is checked
            # on the merged config: hubspot_attribution_warning(), called by cmd_validate.
            hs = dget(data, "forms.hubspot.forms")
            if is_project and not (isinstance(hs, dict) and hs):
                warnings.append("forms.destinations includes hubspot but forms.hubspot.forms is empty: every "
                                "submission is skipped for HubSpot until a form type is mapped")
        if "monday" in names and is_project:
            mb = dget(data, "forms.monday.boards")
            if not (isinstance(mb, dict) and mb):
                warnings.append("forms.destinations includes monday but forms.monday.boards is empty: every "
                                "submission is skipped for monday.com until a board is mapped")
    hs = dget(data, "forms.hubspot.forms")
    if isinstance(hs, dict):
        for k, v in hs.items():
            where = "forms.hubspot.forms.%s" % k
            if not FORM_KEY_RE.match(k):
                errors.append("%s: key must be a form type (lowercase, e.g. contact) or \"*\"" % where)
            if isinstance(v, str):
                v = {"guid": v}
            if not isinstance(v, dict):
                errors.append("%s: expected a form GUID or {\"guid\", \"mode\", \"consent\"}" % where)
                continue
            for fk in v:
                if fk not in ("guid", "mode", "consent"):
                    warnings.append("%s.%s: unknown key (use guid, mode, consent)" % (where, fk))
            guid, mode = v.get("guid", ""), v.get("mode", "")
            if mode not in ("",) + tuple(HUBSPOT_MODES):
                errors.append("%s.mode: %r is not one of form, crm" % (where, mode))
            if not isinstance(guid, str) or (guid and not GUID_RE.match(guid)):
                errors.append("%s.guid: should look like 1a2b3c4d-1a2b-1a2b-1a2b-1a2b3c4d5e6f (HubSpot form ID)" % where)
            elif not guid and mode != "crm":
                warnings.append("%s: no form GUID yet; this form type is skipped for HubSpot until it is set "
                                "(or set mode \"crm\")" % where)
            c = v.get("consent")
            if c is not None:
                if not isinstance(c, dict) or not isinstance(c.get("processText"), str) or not c.get("processText"):
                    errors.append("%s.consent: needs processText (the exact checkbox wording)" % where)
                else:
                    sid = c.get("subscriptionTypeId", "")
                    if sid and not (isinstance(sid, str) and DIGITS_RE.match(sid)):
                        errors.append("%s.consent.subscriptionTypeId: digits, as text" % where)
                    if sid and not c.get("marketingText"):
                        errors.append("%s.consent: subscriptionTypeId needs marketingText (the opt-in wording)" % where)
                    if mode == "crm":
                        warnings.append("%s.consent: ignored in crm mode (the CRM API records no consent)" % where)
    mb = dget(data, "forms.monday.boards")
    if isinstance(mb, dict):
        for k, b in mb.items():
            where = "forms.monday.boards.%s" % k
            if not FORM_KEY_RE.match(k):
                errors.append("%s: key must be a form type (lowercase, e.g. contact) or \"*\"" % where)
            if not isinstance(b, dict):
                errors.append("%s: expected {\"boardId\", \"groups\", \"columns\"}" % where)
                continue
            for fk in b:
                if fk not in ("boardId", "groups", "columns", "topicField", "itemName"):
                    warnings.append("%s.%s: unknown key (use boardId, groups, columns, topicField, itemName)" % (where, fk))
            bid = b.get("boardId", "")
            if not isinstance(bid, str) or (bid and not DIGITS_RE.match(bid)):
                errors.append("%s.boardId: digits, as text (from the board's URL)" % where)
            groups = b.get("groups", {})
            if not isinstance(groups, dict) or not all(isinstance(g, str) for g in groups.values()):
                errors.append("%s.groups: expected {\"<topic>\" or \"*\": \"<group id>\"}" % where)
            elif not bid or not any(groups.values()):
                warnings.append("%s: board or group not set yet; this form type is skipped for monday.com "
                                "(items are never put in a board's top group)" % where)
            cols = b.get("columns", {})
            if not isinstance(cols, dict):
                errors.append("%s.columns: expected {\"<field>\": {\"id\", \"type\"}}" % where)
            else:
                for f, c in cols.items():
                    if not (isinstance(c, dict) and isinstance(c.get("id"), str) and c.get("id")):
                        errors.append("%s.columns.%s: expected {\"id\": \"<column id>\", \"type\": ...}" % (where, f))
                    elif c.get("type") not in MONDAY_COLUMN_TYPES:
                        errors.append("%s.columns.%s.type: %r is not one of %s" % (
                            where, f, c.get("type"), ", ".join(MONDAY_COLUMN_TYPES)))
            for sk in ("topicField", "itemName"):
                if sk in b and not isinstance(b[sk], str):
                    errors.append("%s.%s: expected text" % (where, sk))
    return errors, warnings


def hubspot_attribution_warning(cfg):
    """On the MERGED config: warn when HubSpot form submissions would arrive without the hubspotutk
    cookie, i.e. HubSpot is a form destination in form mode but neither tracking.analytics nor a
    tracking.tags hubspot entry (GTM tag or direct embed) loads the HubSpot tracking code."""
    dest = dget(cfg, "forms.destinations")
    if dest is _MISSING:
        fp = dget(cfg, "forms.provider")
        dest = fp if isinstance(fp, list) else [fp] if isinstance(fp, str) and fp else []
    if not isinstance(dest, list) or "hubspot" not in dest:
        return None
    an = dget(cfg, "tracking.analytics")
    ans = an if isinstance(an, list) else [an]
    if "hubspot" in ans:
        return None
    tags = dget(cfg, "tracking.tags")
    if isinstance(tags, dict):
        for k, v in tags.items():
            if canonical_tag(k) == "hubspot" and isinstance(v, dict) and str(v.get("id") or "").strip():
                return None
    hs = dget(cfg, "forms.hubspot.forms")
    uses_form_mode = not isinstance(hs, dict) or not hs or any(
        isinstance(v, str) or (isinstance(v, dict) and v.get("mode", "form" if v.get("guid") else "crm") == "form")
        for v in hs.values())
    if not uses_form_mode:
        return None
    return ("forms.destinations includes hubspot but neither tracking.analytics nor tracking.tags.hubspot "
            "loads the HubSpot tracking code: form submissions reach HubSpot without visitor attribution "
            "(no hubspotutk cookie)")


def migrate_layer(data):
    """Upgrade one config layer in place (pre-2.0 keys). Returns human-readable notes ([] = nothing)."""
    notes = []
    if not isinstance(data, dict):
        return notes
    forms = data.get("forms")
    if isinstance(forms, dict) and "provider" in forms:
        prov = forms["provider"]
        if "destinations" in forms:
            dests = forms["destinations"]
            first = dests[0] if isinstance(dests, list) and dests else dests
            provs = prov if isinstance(prov, list) else [prov]
            if prov not in (None, "") and provs != (dests if isinstance(dests, list) else [dests]) and prov != first:
                notes.append("WARNING: forms.provider %s dropped; it differs from forms.destinations %s, "
                             "which is kept. Add it to forms.destinations if it was wanted" % (
                                 json.dumps(prov), json.dumps(dests)))
            else:
                notes.append("forms.provider removed (forms.destinations is already set: %s)" % json.dumps(dests))
        else:
            dest = prov if isinstance(prov, list) else [prov] if isinstance(prov, str) and prov else []
            if dest:
                forms["destinations"] = dest
                notes.append("forms.provider %s → forms.destinations %s" % (json.dumps(prov), json.dumps(dest)))
            else:
                notes.append("forms.provider was empty; removed (built-in default [\"resend\"] applies)")
        del forms["provider"]
    return notes


def coerce_form_ids(key, value):
    """monday board/group/column ids and HubSpot subscription type ids are text, like tag IDs."""
    def walk(node, depth_key):
        if isinstance(node, dict):
            return {k: walk(v, k) for k, v in node.items()}
        if isinstance(node, list):
            return [walk(v, depth_key) for v in node]
        if depth_key in ("boardId", "subscriptionTypeId", "id") or depth_key is None:
            return _num_to_str(node)
        return _num_to_str(node) if isinstance(node, (int, float)) and not isinstance(node, bool) else node
    roots = ("forms.monday.boards", "forms.hubspot.forms")
    if any(key == r or key.startswith(r + ".") for r in roots):
        return walk(value, key.split(".")[-1])
    if key in ("forms", "forms.monday", "forms.hubspot") and isinstance(value, dict):
        out = dict(value)
        for sub, inner in (("monday", "boards"), ("hubspot", "forms")):
            node = out if key == "forms." + sub else out.get(sub) if key == "forms" else None
            if isinstance(node, dict) and isinstance(node.get(inner), dict):
                node[inner] = walk(node[inner], inner)
        return out
    return value


# --------------------------------------------------------------------------------------
# Commands
# --------------------------------------------------------------------------------------
def layers(project_arg):
    """Both layers, with pre-2.0 keys migrated in memory (files are rewritten only by set/validate)."""
    user_path = user_config_path()
    user = load_json(user_path) or {}
    proj_path = resolve_project(project_arg if project_arg is not None else True, must_exist=False)
    project = load_json(proj_path) or {}
    migrate_layer(user)
    migrate_layer(project)
    return user, project, proj_path


def scoped(scope, project_arg):
    user, project, proj_path = layers(project_arg)
    if scope == "defaults":
        data = copy.deepcopy(DEFAULTS)
    elif scope == "user":
        data = user
    elif scope == "project":
        if not proj_path or not os.path.isfile(proj_path):
            die("no project file (looked for %s from %s)" % (PROJECT_FILE, os.getcwd()), 1)
        data = project
    else:
        data = deep_merge(deep_merge(DEFAULTS, user), project)
    return data, project


def emit(value):
    if isinstance(value, (dict, list)):
        print(json.dumps(value, indent=2, ensure_ascii=False))
    elif isinstance(value, bool):
        print("true" if value else "false")
    elif value is None:
        print("null")
    else:
        print(value)


def cmd_path(a):
    if a.project is not None:
        p = resolve_project(a.project, must_exist=False)
        if not p or not os.path.isfile(p):
            die("no %s found from %s" % (PROJECT_FILE, os.getcwd()), 1)
        print(p)
    else:
        print(user_config_path())


def cmd_show(a):
    data, project = scoped(a.scope, a.project)
    if a.expand:
        data = expand(data, a.code or project.get("code"))
        if isinstance(data, dict) and isinstance(data.get("paths"), dict):
            data = dict(data, paths=expand_home(data["paths"]))
    emit(mask_secrets(data))


def cmd_get(a):
    data, project = scoped(a.scope, a.project)
    value = dget(data, a.key)
    if value is _MISSING and a.key == "forms.provider":
        # Deprecated alias for older callers: the first destination.
        dest = dget(data, "forms.destinations")
        if isinstance(dest, list) and dest:
            sys.stderr.write("note: forms.provider is deprecated; this is forms.destinations[0]\n")
            value = dest[0]
    if value is _MISSING:
        die("%s is not set" % a.key, 1)
    if a.expand:
        value = expand(value, a.code or project.get("code"))
        if a.key == "paths" or a.key.startswith("paths."):
            value = expand_home(value)
    if looks_secret(a.key, value):
        die("%s looks like a secret and is not printed" % a.key, 1)
    emit(mask_secrets(value, a.key) if isinstance(value, (dict, list)) else value)


def target_for_write(project_arg):
    if project_arg is None:
        return user_config_path(), USER_SCHEMA
    return resolve_project(project_arg, must_exist=project_arg is True), PROJECT_SCHEMA


def cmd_set(a):
    path, schema = target_for_write(a.project)
    data = load_json(path) or {"version": SCHEMA_VERSION}
    key = a.key
    value = coerce_form_ids(key, coerce_ids(key, parse_value(a.value)))
    if key == "forms.provider":
        key = "forms.destinations"
        value = value if isinstance(value, list) else [value]
        sys.stderr.write("note: forms.provider is deprecated; writing forms.destinations %s\n" % json.dumps(value))
    hits = list(secret_paths(value, key))
    if hits:
        die("refusing to store a secret-looking value at %s. Use scripts/secrets.py put %s" % (
            ", ".join(hits), key.split(".")[-1].upper()), 1)
    dset(data, key, value, merge=a.merge)
    for note in migrate_layer(data):
        sys.stderr.write("migrated: %s\n" % note)
    errors, warnings = validate(data, schema, os.path.basename(path))
    for w in warnings:
        sys.stderr.write("warning: %s\n" % w)
    if errors and not a.force:
        for e in errors:
            sys.stderr.write("error: %s\n" % e)
        die("not written (fix the value, or pass --force)", 1)
    write_json(path, data)
    sys.stderr.write("set %s in %s\n" % (key, path))


def cmd_unset(a):
    path, _ = target_for_write(a.project)
    data = load_json(path)
    if data is None or not dunset(data, a.key):
        die("%s is not set in %s" % (a.key, path), 1)
    write_json(path, data)
    sys.stderr.write("unset %s in %s\n" % (a.key, path))


def migrate_file(path, data, write, check=None):
    """Apply migrate_layer to a loaded file in memory. Rewrite the file only when `write` (not
    --no-migrate) and `check(data)` (validation of the migrated data) returns no errors.
    Returns (printable notes, errors, warnings)."""
    notes = migrate_layer(data)
    errors, warnings = check(data) if check else ([], [])
    do_write = bool(notes) and write and not errors
    if do_write:
        write_json(path, data)
    out = ["%s %s: %s" % ("migrated" if do_write else "would migrate", path, n) for n in notes]
    if notes and write and errors:
        out.append("not migrated %s: validation failed; fix the errors below, then run validate again" % path)
    return out, errors, warnings


def cmd_validate(a):
    all_errors, all_warnings, checked = [], [], []
    upath = user_config_path()
    user = load_json(upath)
    proj = None
    if user is not None:
        notes, e, w = migrate_file(upath, user, not a.no_migrate,
                                   lambda d: validate(d, USER_SCHEMA, upath))
        for n in notes:
            print(n)
        all_errors += e
        all_warnings += w
        checked.append(upath)
    if not a.user_only:
        ppath = resolve_project(a.project if a.project is not None else True, must_exist=a.project not in (None, True))
        if ppath and os.path.isfile(ppath):
            proj = load_json(ppath)

            def check_project(d):
                e, w = validate(d, PROJECT_SCHEMA, ppath)
                if not d.get("code"):
                    e.append("%s: code: required in a project file" % ppath)
                return e, w
            notes, e, w = migrate_file(ppath, proj, not a.no_migrate, check_project)
            for n in notes:
                print(n)
            all_errors += e
            all_warnings += w
            checked.append(ppath)
        elif a.project not in (None, True):
            all_errors.append("project file not found: %s" % ppath)
    if checked:
        merged = deep_merge(deep_merge(DEFAULTS, user if isinstance(user, dict) else {}),
                            proj if isinstance(proj, dict) else {})
        hw = hubspot_attribution_warning(merged)
        if hw:
            all_warnings.append("merged config: %s" % hw)
    for w in all_warnings:
        print("warning: %s" % w)
    for e in all_errors:
        print("error: %s" % e)
    if not checked:
        print("nothing to validate: no user config at %s and no %s found" % (upath, PROJECT_FILE))
        return 0
    print("%s: %s" % ("FAIL" if all_errors else "OK", ", ".join(checked)))
    return 1 if all_errors else 0


def cmd_init_project(a):
    path = os.path.abspath(os.path.expanduser(a.file))
    # A folder (existing, or any path not ending in .json) gets <folder>/wp2next.json; the folder is created.
    if os.path.isdir(path) or not path.lower().endswith(".json"):
        path = os.path.join(path, PROJECT_FILE)
    if os.path.exists(path) and not a.force:
        die("%s already exists (pass --force to overwrite)" % path, 1)
    user = load_json(user_config_path()) or {}
    migrate_layer(user)
    cfg = deep_merge(DEFAULTS, user)
    code = (a.code or "").strip()
    if not code:
        die("--code is required (the short site code that fills {code}, e.g. --code acme)")
    if not PATTERNS["code"][0].match(code):
        die("--code %r: %s" % (code, PATTERNS["code"][1]))

    def name(key):
        return expand(cfg["naming"][key], code) if code else ""

    display = a.display_name or ""
    tr = cfg["tracking"]
    tag_manager = tr.get("tagManager") or "gtm"
    # Default extra tags are seeded as {"id": ""} = chosen, ID pending (collected in phase 5).
    # gtm-container.py skips a tag with an empty id and lists it as open, so GA4/GTM still generate.
    # Extra tags only exist with GTM; without a tag manager nothing is seeded.
    tags = {t: {"id": ""} for t in tr.get("defaultExtraTags", [])} if tag_manager == "gtm" else {}
    cmp = tr.get("cmp")
    if isinstance(cmp, str):                       # v1 user config held a product name
        cmp = {"provider": cmp.strip().lower() if cmp.strip().lower() in CMP_PROVIDERS else ("other" if cmp else "")}
    cmp = cmp if isinstance(cmp, dict) else {}
    sc = tr.get("searchConsole") if isinstance(tr.get("searchConsole"), dict) else {}
    # secrets.namespace wins; the old naming.secretsNamespace is used only when the user config never set it.
    ns = dget(user, "secrets.namespace")
    if ns in (_MISSING, None, ""):
        ns = dget(user, "naming.secretsNamespace")
    if ns in (_MISSING, None, ""):
        ns = DEFAULTS["secrets"]["namespace"]
    project = {
        "version": SCHEMA_VERSION,
        "wp2next": {"version": skill_version()},
        "code": code,
        "displayName": display,
        "domain": a.domain or "",
        "localSlug": a.local_slug or "",
        "repo": a.repo or name("repo"),
        "vercelProject": a.vercel_project or name("vercelProject"),
        "studioHost": a.studio_host or name("studioHost"),
        "github": {"owner": cfg["github"]["owner"], "visibility": cfg["github"]["visibility"]},
        "vercel": {"team": cfg["vercel"]["team"]},
        "sanity": {"org": cfg["sanity"]["org"], "projectId": "", "dataset": "production"},
        "secrets": {"backend": cfg["secrets"]["backend"], "namespace": expand(ns, code)},
        "mode": a.mode or cfg["parity"]["defaultMode"],
        "breakpoint": None,
        "forms": {
            "destinations": copy.deepcopy(cfg["forms"].get("destinations") or ["resend"]),
            "source": a.domain or "",
            "recipients": [],
            # Public IDs only (form GUIDs, board/group/column ids); collected in phases 7-8.
            "hubspot": {"forms": {}},
            "monday": {"boards": {}, "defaultCountry": dget(cfg, "forms.monday.defaultCountry")
                       if isinstance(dget(cfg, "forms.monday.defaultCountry"), str) else "US"},
        },
        "tracking": {
            "analytics": copy.deepcopy(tr.get("analytics", "ga4")),
            "tagManager": tag_manager,
            "searchConsole": {"google": bool(sc.get("google", True)), "bing": bool(sc.get("bing", True))},
            "gtm": "",
            "ga4": "",
            # Set once the Domain property is verified (phase 11); "" until then.
            "gscProperty": "",
            "tags": tags,
            "consent": tr.get("consent", "us-only"),
            "cmp": {
                "provider": cmp.get("provider", ""),
                "id": "",                                   # per site; collected in phase 5
                "googleCertified": bool(cmp.get("googleCertified", False)),
                "detectedFromWp": "",                       # filled by the phase 1 inventory
            },
        },
        "compliance": {"industry": [], "regions": [], "lastScan": ""},
        "handoff": {"status": "not-started", "supportUntil": "", "checklist": {}},
        "phases": {str(i): "todo" for i in range(1, 13)},
        "departures": [],
        "parity": {"signedOff": None},
        "lighthouse": {"lastRun": ""},
        "status": {"dashboardUrl": ""},
        "optimize": {"lastRun": ""},
        "routes": {"brand": cfg["routes"].get("brand", "auto"), "components": cfg["routes"].get("components", "auto")},
        "brand": {"guide": bool(cfg["brand"].get("guide", True)), "slug": code, "edition": "",
                  "status": "proposed", "signedOff": None},
        "seo": {"aiCrawlers": cfg["seo"].get("aiCrawlers", "undecided"), "llmsTxt": bool(cfg["seo"].get("llmsTxt")),
                "indexNow": bool(cfg["seo"].get("indexNow")), "lastParity": "", "lastAudit": ""},
        "content": {"voiceGuide": "docs/content/voice.md", "lastAudit": ""},
        "report": {"status": "not-asked", "mode": "", "id": "", "sentAt": "", "issueUrl": "",
                   "endpoint": ""},
    }
    if a.legacy:
        # A site built by wp2next 1.x: `upgrade` reads this version to pick the migration notes.
        project["wp2next"] = {"version": "1.0.0"}
        sys.stderr.write("note: --legacy: wp2next.version 1.0.0. Check repo, vercelProject, studioHost and "
                         "sanity.projectId against the existing repo, and set forms.destinations from its "
                         "FORMS_PROVIDER env (1.x default: webhook)\n")
    if not project["wp2next"]["version"]:
        del project["wp2next"]
    errors, warnings = validate(project, PROJECT_SCHEMA, os.path.basename(path))
    for w in warnings:
        sys.stderr.write("warning: %s\n" % w)
    if errors:
        for e in errors:
            sys.stderr.write("error: %s\n" % e)
        die("not written", 1)
    write_json(path, project)
    print(path)


FORMS_TS_HEADER = """/**
 * apps/web/src/lib/forms/config.ts — GENERATED from wp2next.json `forms`; do not edit by hand.
 *
 *   python3 "$SKILL/scripts/config.py" forms-config --project --out apps/web/src/lib/forms/config.ts
 *   python3 "$SKILL/scripts/config.py" forms-config --project --check apps/web/src/lib/forms/config.ts
 *
 * Only public IDs live here (HubSpot form GUIDs, monday board/group/column ids). Keys and tokens are
 * env vars (references/forms.md). Env FORMS_DESTINATIONS overrides `destinations` per environment,
 * e.g. "resend" in Preview so test submissions stay out of the CRM.
 */
import type { FormsConfig } from "./shared";

export const FORMS_CONFIG: FormsConfig = """


def forms_ts(cfg):
    forms = cfg.get("forms") if isinstance(cfg.get("forms"), dict) else {}
    hs = dget(cfg, "forms.hubspot.forms")
    mb = dget(cfg, "forms.monday.boards")
    country = dget(cfg, "forms.monday.defaultCountry")
    out = {
        "destinations": forms.get("destinations") or ["resend"],
        "hubspot": {"forms": hs if isinstance(hs, dict) else {}},
        "monday": {"boards": mb if isinstance(mb, dict) else {},
                   "defaultCountry": country if isinstance(country, str) and country else "US"},
    }
    return FORMS_TS_HEADER + json.dumps(out, indent=2, ensure_ascii=False) + ";\n"


def cmd_forms_config(a):
    user, project, proj_path = layers(a.project if a.project is not None else True)
    if not proj_path or not os.path.isfile(proj_path):
        die("no %s found (run inside the site repo or pass --project FILE)" % PROJECT_FILE, 1)
    cfg = deep_merge(deep_merge(DEFAULTS, user), project)
    errors, warnings = validate(project, PROJECT_SCHEMA, os.path.basename(proj_path))
    hw = hubspot_attribution_warning(cfg)
    if hw:
        warnings.append(hw)
    for w in warnings:
        sys.stderr.write("warning: %s\n" % w)
    if errors:
        for e in errors:
            sys.stderr.write("error: %s\n" % e)
        die("fix wp2next.json first", 1)
    text = forms_ts(cfg)
    if a.check:
        try:
            with open(a.check, "r", encoding="utf-8") as fh:
                current = fh.read()
        except OSError:
            die("%s not found; generate it with --out" % a.check, 1)
        if current != text:
            print("STALE: %s differs from wp2next.json forms; regenerate with --out" % a.check)
            return 1
        print("OK: %s matches wp2next.json" % a.check)
        return 0
    if a.out:
        d = os.path.dirname(os.path.abspath(a.out))
        try:
            os.makedirs(d, exist_ok=True)
            with open(a.out, "w", encoding="utf-8") as fh:
                fh.write(text)
        except OSError as exc:
            die("cannot write %s: %s" % (a.out, exc.strerror or exc), 1)
        sys.stderr.write("wrote %s\n" % a.out)
        return 0
    sys.stdout.write(text)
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
    p = argparse.ArgumentParser(prog="config.py", description="wp2next config helper (no secrets).")
    sub = p.add_subparsers(dest="cmd")

    def add_project(sp, optional_path=True):
        if optional_path:
            sp.add_argument("--project", nargs="?", const=True, default=None, metavar="FILE",
                            help="use the project file (auto-discovered when FILE is omitted)")
        else:
            sp.add_argument("--project", default=None, metavar="FILE")

    def add_scope(sp):
        sp.add_argument("--scope", choices=["merged", "user", "project", "defaults"], default="merged")
        sp.add_argument("--expand", action="store_true",
                        help="replace {code} with the project code; expand a leading ~ in paths.*")
        sp.add_argument("--code", help="code to use with --expand when no project file exists")

    sp = sub.add_parser("path", help="print the user config path (or the project file with --project)")
    add_project(sp)
    sp.set_defaults(fn=cmd_path)

    sp = sub.add_parser("show", help="print the effective config as JSON")
    add_project(sp)
    add_scope(sp)
    sp.set_defaults(fn=cmd_show)

    sp = sub.add_parser("get", help="print one dotted key")
    sp.add_argument("key")
    add_project(sp)
    add_scope(sp)
    sp.set_defaults(fn=cmd_get)

    sp = sub.add_parser("set", help="write one dotted key (user config unless --project)")
    sp.add_argument("key")
    sp.add_argument("value")
    add_project(sp)
    sp.add_argument("--merge", action="store_true", help="deep-merge an object value instead of replacing")
    sp.add_argument("--force", action="store_true", help="write even if validation fails")
    sp.set_defaults(fn=cmd_set)

    sp = sub.add_parser("unset", help="remove one dotted key")
    sp.add_argument("key")
    add_project(sp)
    sp.set_defaults(fn=cmd_unset)

    sp = sub.add_parser("validate", help="check the user config and the project file against the schema "
                                         "(and migrate pre-2.0 keys in place)")
    add_project(sp)
    sp.add_argument("--user-only", action="store_true")
    sp.add_argument("--no-migrate", action="store_true", help="report pre-2.0 keys but do not rewrite the files")
    sp.set_defaults(fn=cmd_validate)

    sp = sub.add_parser("init-project", help="create wp2next.json from the user defaults")
    sp.add_argument("file")
    sp.add_argument("--code", help="short site code (required), e.g. acme")
    sp.add_argument("--display-name")
    sp.add_argument("--domain")
    sp.add_argument("--local-slug")
    sp.add_argument("--mode", choices=MODES)
    sp.add_argument("--legacy", action="store_true",
                    help="the repo was built by wp2next 1.x: record wp2next.version 1.0.0 so `upgrade` runs")
    sp.add_argument("--repo", help="actual repo name (default: naming.repo pattern)")
    sp.add_argument("--vercel-project", help="actual Vercel project name (default: naming pattern)")
    sp.add_argument("--studio-host", help="actual Sanity Studio host (default: naming pattern)")
    sp.add_argument("--force", action="store_true")
    sp.set_defaults(fn=cmd_init_project)

    sp = sub.add_parser("forms-config", help="print apps/web/src/lib/forms/config.ts from wp2next.json forms")
    add_project(sp)
    g = sp.add_mutually_exclusive_group()
    g.add_argument("--out", metavar="FILE", help="write the file")
    g.add_argument("--check", metavar="FILE", help="exit 1 when FILE differs from wp2next.json")
    sp.set_defaults(fn=cmd_forms_config)

    a = p.parse_args(argv)
    if not getattr(a, "fn", None):
        p.print_help()
        return 2
    rc = a.fn(a)
    return rc or 0


if __name__ == "__main__":
    sys.exit(main())
