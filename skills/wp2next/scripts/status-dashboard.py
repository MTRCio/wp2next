#!/usr/bin/env python3
"""wp2next status dashboard: one self-contained HTML page for a migration.

Python 3.9+, standard library only. Read-only except for the output file.

    python3 status-dashboard.py                       # nearest wp2next.json -> .wp2next/status.html
    python3 status-dashboard.py --project path/to/wp2next.json --out /tmp/status.html
    python3 status-dashboard.py --root path/to/repo   # no wp2next.json yet: shows what exists

Reads (each one optional; missing data shows as "not run yet"):
  wp2next.json                                  phases, mode, tracking, handoff, report, departures, parity.signedOff
  .wp2next/lighthouse/*.json                    scripts/lighthouse.mjs output; compares the newest `wp` run
                                                with the newest `next*` run by date (not `next-pre-*`)
  apps/web/parity/report.json                   parity.ts pixel diff rows
  apps/web/parity/{wp,next}/measurements.json   capture.ts probe measurements
  apps/web/parity/content-report.json           facelift content parity rows
  .compliance/reports/*.json                    scripts/compliance-scan.mjs reports
  .impeccable/reports/*.md                      file names only
  .wp2next/seo/*.json                           seo-scan.mjs reports (newest per mode: parity, audit, aeo)
  .wp2next/content/audit-*.md                   content audit (section headings and item counts)
  .wp2next/optimize/*                           optimize report file names
  packages/brand/brands/*.json                  brand edition, colors, type licenses, sign-off rows
  docs/brand-signoff.md                         open / closed sign-off rows
  git branch and last commit                    via `git` if available

The page has no scripts and makes no network requests (a CSP meta tag forbids them). Every string
passes through mask() first: emails, phone numbers, token-like values, key=... query parameters and
home-folder paths are replaced. Tracking IDs and form recipients are never shown, only "set" or
"missing".

Exit codes: 0 written, 2 usage error.
"""

import argparse
import datetime
import html
import json
import math
import os
import re
import statistics
import subprocess
import sys
from pathlib import Path

PROJECT_FILE = "wp2next.json"

# --------------------------------------------------------------------------------------
# Masking
# --------------------------------------------------------------------------------------
SECRET_KEY_RE = re.compile(r"(token|password|passwd|secret|api[_-]?key|private[_-]?key|webhook[_-]?url)", re.I)
SECRET_KEY_ALLOW = {"secrets", "backend", "account", "namespace", "secretsNamespace"}
CONTACT_KEY_RE = re.compile(r"^(recipients|to|cc|bcc|email|emails|phone|phones|contact|contacts)$", re.I)
TEXT_MASKS = [
    # Secret assignments in free text ("token=abc...", "API_KEY: abc..."), same idea as scrub-check.py.
    (re.compile(r"(?i)\b([A-Z0-9_]*(?:token|secret|password|passwd|api[_-]?key|private[_-]?key)[A-Z0-9_]*\s*[:=]\s*)[\"']?[^\s\"'<>&]{6,}"),
     r"\1[redacted]"),
    (re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"), "[email]"),
    (re.compile(r"(?<![\w.])(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)\s?|\d{3}[\s.-])\d{3}[\s.-]\d{4}(?![\w])"), "[phone]"),
    (re.compile(r"(?<![\w])\+\d{10,15}(?![\w])"), "[phone]"),
    (re.compile(r"\b(?:ghp_|gho_|ghs_|ghu_|github_pat_|sk-|sk_live_|sk_test_|rk_live_|xox[abprs]-|ops_|dp\.st\.)[A-Za-z0-9_\-.]{6,}"), "[redacted]"),
    (re.compile(r"\bAKIA[0-9A-Z]{12,}\b"), "[redacted]"),
    (re.compile(r"\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}\b"), "[redacted]"),
    (re.compile(r"\bAIza[0-9A-Za-z_\-]{30,}"), "[redacted]"),
    (re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}"), "[redacted]"),
    (re.compile(r"([?&](?:key|api_key|apikey|token|access_token|auth|sig|signature|secret|password)=)[^&\s\"'<>]+", re.I), r"\1[redacted]"),
    (re.compile(r"/Users/[^/\s\"'<>]+"), "~"),
    (re.compile(r"(?<![\w.-])/home/[^/\s\"'<>]+(?=/(?:Sites|Developer|src|code|projects|work|dev|\.))"), "~"),
    (re.compile(r"[A-Za-z]:\\Users\\[^\\\s\"'<>]+", re.I), "~"),
]


def mask(text):
    """Replace anything that could be private in free text."""
    s = str(text)
    for rx, rep in TEXT_MASKS:
        s = rx.sub(rep, s)
    return s


def mask_tree(node, key=""):
    """Drop secret-named and contact-named values from loaded JSON before anything reads it."""
    if isinstance(node, dict):
        out = {}
        for k, v in node.items():
            if k not in SECRET_KEY_ALLOW and SECRET_KEY_RE.search(str(k)) and isinstance(v, (str, int, float)):
                out[k] = "[redacted]"
            elif CONTACT_KEY_RE.match(str(k)) and isinstance(v, (str, list)):
                out[k] = "[hidden]"
            else:
                out[k] = mask_tree(v, k)
        return out
    if isinstance(node, list):
        return [mask_tree(v, key) for v in node]
    if isinstance(node, str):
        return mask(node)
    return node


def esc(text):
    return html.escape(mask("" if text is None else text), quote=True)


# --------------------------------------------------------------------------------------
# Loading
# --------------------------------------------------------------------------------------
def find_project_file(start):
    d = os.path.abspath(start)
    while True:
        cand = os.path.join(d, PROJECT_FILE)
        if os.path.isfile(cand):
            return cand
        parent = os.path.dirname(d)
        if parent == d:
            return None
        d = parent


def load_json(path):
    try:
        with open(path, encoding="utf-8") as fh:
            return mask_tree(json.load(fh))
    except (OSError, ValueError):
        return None


def num(v):
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, (int, float)) and not (isinstance(v, float) and math.isnan(v)):
        return v
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def git_info(root):
    def run(*args):
        try:
            r = subprocess.run(["git", "-C", str(root)] + list(args), capture_output=True, encoding="utf-8",
                               errors="replace", timeout=5)
            return r.stdout.strip() if r.returncode == 0 else ""
        except (OSError, subprocess.SubprocessError):
            return ""
    branch = run("rev-parse", "--abbrev-ref", "HEAD")
    if not branch:
        return None
    last = run("log", "-1", "--format=%cr")
    dirty = run("status", "--porcelain")
    return {"branch": branch, "last": last, "dirty": len([l for l in dirty.splitlines() if l.strip()])}


# Lighthouse ---------------------------------------------------------------------------
LH_CATS = [("perf", "Performance"), ("a11y", "Accessibility"), ("bp", "Best practices"), ("seo", "SEO")]
LH_METRICS = [("lcp", "LCP", "ms"), ("cls", "CLS", ""), ("inp", "INP", "ms"), ("tbt", "TBT", "ms")]
FORMS = ["mobile", "desktop"]


def load_lighthouse(root):
    runs = []
    d = root / ".wp2next" / "lighthouse"
    for f in sorted(d.glob("*.json")) if d.is_dir() else []:
        data = load_json(f)
        if not isinstance(data, dict) or not isinstance(data.get("pages"), dict):
            continue
        label = str(data.get("label") or f.stem.split("-")[0])
        runs.append({"file": f.name, "label": label, "date": str(data.get("date") or ""),
                     "mtime": f.stat().st_mtime, "data": data})
    runs.sort(key=lambda r: (r["date"], r["mtime"]))
    return runs


def has_prefix(label, prefix):
    return label == prefix or label.startswith(prefix + "-")


def pick_before(runs, label=None):
    """The WordPress run to compare against: --before-label, else the newest `wp`, else the newest `wp-*`."""
    if label:
        cands = [r for r in runs if r["label"] == label]
    else:
        cands = [r for r in runs if r["label"] == "wp"] or [r for r in runs if has_prefix(r["label"], "wp")]
    return cands[-1] if cands else None


def pick_after(runs, label=None):
    """The Next run to show: --after-label, else the newest (date, mtime) `next*` run that is not a
    `next-pre-*` baseline (next, next-prelaunch, next-post-optimize ...). Only baselines: the newest of those."""
    if label:
        cands = [r for r in runs if r["label"] == label]
        return cands[-1] if cands else None
    nxt = [r for r in runs if has_prefix(r["label"], "next")]
    main = [r for r in nxt if not r["label"].startswith("next-pre-")]
    cands = main or nxt
    return cands[-1] if cands else None


def lh_medians(data, form):
    med = (data.get("medians") or {}).get(form)
    if isinstance(med, dict) and med:
        return med
    out = {}
    for key, _, _ in LH_METRICS + [(c, l, "") for c, l in LH_CATS]:
        vals = [num(((p or {}).get(form) or {}).get(key)) for p in data["pages"].values()]
        vals = [v for v in vals if v is not None]
        out[key] = statistics.median(vals) if vals else None
    return out


def regression(key, before, after):
    """None, 'better', 'worse' or 'blocker' (a11y / SEO drop blocks the launch gate)."""
    b, a = num(before), num(after)
    if b is None or a is None:
        return None
    if key in ("a11y", "seo"):
        return "blocker" if a < b else ("better" if a > b else None)
    if key in ("perf", "bp"):
        return "worse" if a <= b - 5 else ("better" if a >= b + 5 else None)
    if key == "cls":
        return "worse" if a - b > 0.02 else ("better" if b - a > 0.02 else None)
    floor = 100 if key == "lcp" else 50
    if a - b > max(floor, 0.1 * b):
        return "worse"
    if b - a > max(floor, 0.1 * b):
        return "better"
    return None


def fmt_metric(key, v):
    v = num(v)
    if v is None:
        return "–"
    if key == "cls":
        return "%.3f" % v
    if key in ("lcp",):
        return "%.2f s" % (v / 1000.0)
    if key in ("inp", "tbt"):
        return "%d ms" % round(v)
    return "%d" % round(v)


def fmt_delta(key, before, after):
    b, a = num(before), num(after)
    if b is None or a is None:
        return ""
    d = a - b
    if key == "cls":
        return "%+.3f" % d
    if key == "lcp":
        return "%+.2f s" % (d / 1000.0)
    if key in ("inp", "tbt"):
        return "%+d ms" % round(d)
    return "%+d" % round(d)


# Parity -------------------------------------------------------------------------------
PROPS = ["fontSize", "lineHeight", "fontWeight", "fontFamily", "color", "paddingTop", "paddingBottom",
         "paddingLeft", "marginTop", "marginBottom"]


def slug_of(path):
    return "home" if path == "/" else path.strip("/").replace("/", "__")


def probe_mismatches(wp, nx):
    """Same rules as compare.py: box delta > 0.5px or a changed computed property."""
    out = {}
    for key, a in (wp or {}).items():
        if not isinstance(a, dict):
            continue
        width, _, path = key.partition("/")
        b = (nx or {}).get(key)
        cell = {"captured": isinstance(b, dict), "off": 0, "height": None}
        if isinstance(b, dict):
            for probe, pa in a.items():
                if probe == "docHeight":
                    cell["height"] = (num(pa), num(b.get("docHeight")))
                    continue
                pb = b.get(probe)
                if not isinstance(pa, dict) or not isinstance(pb, dict):
                    cell["off"] += 1
                    continue
                box = [abs((num(y) or 0) - (num(x) or 0)) for x, y in zip(pa.get("box", []), pb.get("box", []))]
                fam = lambda s: str(s or "").split(",")[0].strip().strip('"')
                props = [p for p in PROPS if pa.get(p) != pb.get(p) and not (p == "fontFamily" and fam(pa.get(p)) == fam(pb.get(p)))]
                if any(v > 0.5 for v in box) or props:
                    cell["off"] += 1
        out[(slug_of("/" + path), width)] = cell
    return out


def load_parity(root):
    pdir = root / "apps" / "web" / "parity"
    rows = load_json(pdir / "report.json")
    rows = rows if isinstance(rows, list) else None
    wp_m = load_json(pdir / "wp" / "measurements.json")
    nx_m = load_json(pdir / "next" / "measurements.json")
    probes = probe_mismatches(wp_m, nx_m) if isinstance(wp_m, dict) else None
    content = load_json(pdir / "content-report.json")
    content = content if isinstance(content, list) else None
    baseline = sorted(p.name for p in (pdir / "wp").iterdir() if p.is_dir()) if (pdir / "wp").is_dir() else []
    return {"rows": rows, "probes": probes, "content": content, "baselineWidths": baseline,
            "hasWpMeasurements": isinstance(wp_m, dict), "hasNextMeasurements": isinstance(nx_m, dict)}


# Compliance ---------------------------------------------------------------------------
SEVERITIES = ["high", "medium", "low", "info"]


def load_compliance(root):
    d = root / ".compliance" / "reports"
    reports = []
    for f in sorted(d.glob("*.json")) if d.is_dir() else []:
        data = load_json(f)
        if not isinstance(data, dict) or not isinstance(data.get("findings"), list):
            continue
        reports.append({"file": f.name, "date": str(data.get("date") or f.stem[:10]), "mtime": f.stat().st_mtime,
                        "label": str(data.get("label") or ""), "data": data})
    reports.sort(key=lambda r: (r["date"], r["mtime"]))
    latest = {}
    for r in reports:
        latest[r["label"]] = r
    return reports, latest


# --------------------------------------------------------------------------------------
# Content
# --------------------------------------------------------------------------------------
PHASES = [
    ("1", "Inventory", "Findings list written: where content lives, plugins, forms, tracking."),
    ("2", "Snapshot", "export.json, custom.css, theme files, rendered HTML and media saved."),
    ("3", "Scaffold", "pnpm lint and pnpm typecheck pass on the empty scaffold; no .env files in git."),
    ("4", "Parity baseline", "WordPress screenshots and probe measurements at 390/1440/1920/2560."),
    ("5", "Tokens, chrome, tracking", "/components/ shows tokens, type scale, buttons, header and footer; brand package seeded."),
    ("6", "Content contract", "pnpm typecheck passes with fixtures or queries producing the content types."),
    ("7", "Sanity", "Studio loads at <studioHost>.sanity.studio and an edit saves."),
    ("8", "Blocks & routes", "Every URL in content/urls.txt returns 200 on localhost:3000."),
    ("9", "Visual parity", "Document heights equal and probe boxes within 0.5px on every page and width."),
    ("10", "Mobile + quality", "Critique and audit reports triaged; no open WCAG 2.2 AA failure."),
    ("11", "Infrastructure", "A push to main deploys and routes return 200; a Studio edit revalidates."),
    ("12", "Handover docs + cutover", "Compliance gate passed, CLAUDE.md complete, DNS cut over."),
]
MODES = {"pixel": "Pixel parity", "faithful": "Faithful", "facelift": "Facelift"}
STATE_LABEL = {"done": "Done", "in-progress": "In progress", "todo": "To do"}


def badge(text, kind):
    return '<span class="badge %s">%s</span>' % (kind, esc(text))


def not_run(what, how=""):
    tail = ' <span class="muted">%s</span>' % how if how else ""
    return '<p class="empty"><strong>Not run yet.</strong> %s%s</p>' % (esc(what), tail)


def code(s):
    return "<code>%s</code>" % esc(s)


def ring(score, label, delta_html=""):
    s = num(score)
    pct = max(0.0, min(100.0, s)) if s is not None else 0.0
    kind = "none" if s is None else ("good" if s >= 90 else ("ok" if s >= 50 else "bad"))
    r = 26
    c = 2 * math.pi * r
    dash = c * pct / 100.0
    txt = "–" if s is None else "%d" % round(s)
    aria = "%s: %s" % (label, "no data" if s is None else "%d of 100" % round(s))
    return ('<figure class="ring %s"><svg viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="%s">'
            '<circle cx="32" cy="32" r="%d" class="track"/>'
            '<circle cx="32" cy="32" r="%d" class="arc" stroke-dasharray="%.2f %.2f" transform="rotate(-90 32 32)"/>'
            '<text x="32" y="37" text-anchor="middle">%s</text></svg>'
            '<figcaption>%s%s</figcaption></figure>') % (kind, esc(aria), r, r, dash, c, esc(txt), esc(label), delta_html)


def next_step(project, ctx):
    if project is None:
        return ("No wp2next.json here yet.", "wp2next migrate")
    phases = project.get("phases") if isinstance(project.get("phases"), dict) else {}
    mode = project.get("mode") or "pixel"
    for pid, name, check in PHASES:
        state = phases.get(pid, "todo")
        if state != "done":
            text = "Phase %s, %s (%s). Checkpoint: %s" % (pid, name, STATE_LABEL.get(state, state), check)
            if pid == "9" and mode == "faithful":
                text = "Phase 9, Visual parity (%s). Checkpoint: the user approved the parity review." % STATE_LABEL.get(state, state)
            if pid == "9" and mode == "facelift":
                text = "Phase 9, Visual parity (%s). Checkpoint: facelift build checkpoint and content parity pass." % STATE_LABEL.get(state, state)
            if pid == "4" and not ctx["lh_before"]:
                text += " Also record the WordPress Lighthouse baseline."
            return (text, "wp2next migrate")
    if not ctx["comp_latest"]:
        return ("All phases recorded as done. Run the compliance gate before launch.", "wp2next compliance")
    if ctx["comp_high"]:
        return ("%d high compliance finding(s) open. Fix or accept each in writing." % ctx["comp_high"], "wp2next compliance")
    if not ctx["lh_after"]:
        return ("Measure the Next production build with Lighthouse to compare against WordPress.",
                "node <skill>/scripts/lighthouse.mjs --base <next url> --label next")
    if ctx["lh_blockers"]:
        return ("Accessibility or SEO scores dropped versus WordPress. Fix before launch.", "wp2next optimize")
    seo_parity = ctx["seo_latest"].get("parity")
    if not seo_parity:
        return ("Compare titles, descriptions, canonicals and structured data with WordPress before launch.", "wp2next seo parity")
    if seo_parity["blockers"]:
        return ("SEO parity has %d blocker(s). Fix them or approve each as a departure." % seo_parity["blockers"], "wp2next seo parity")
    hs = (project.get("handoff") or {}).get("status") or "not-started"
    if hs != "done":
        return ("Hand the site over to its owner.", "wp2next handoff")
    return ("Migration complete. Keep an eye on Search Console and Core Web Vitals.", "wp2next status")


# --------------------------------------------------------------------------------------
# Sections
# --------------------------------------------------------------------------------------
def section(sid, title, body, note=""):
    n = '<p class="note">%s</p>' % note if note else ""
    return '<section id="%s" aria-labelledby="%s-h"><h2 id="%s-h">%s</h2>%s%s</section>' % (sid, sid, sid, esc(title), n, body)


def table(caption, head, rows, cls=""):
    th = "".join('<th scope="col">%s</th>' % h for h in head)
    body = "".join("<tr>%s</tr>" % "".join(r) for r in rows)
    return ('<div class="scroll" role="region" aria-label="%s" tabindex="0"><table class="%s"><caption>%s</caption>'
            "<thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>") % (esc(caption), cls, esc(caption), th, body)


def sec_phases(project):
    phases = (project or {}).get("phases")
    phases = phases if isinstance(phases, dict) else {}
    items = []
    done = 0
    for pid, name, check in PHASES:
        state = phases.get(pid, "todo") if project else "todo"
        done += state == "done"
        items.append('<li class="ph %s"><span class="pn"><span class="dot" aria-hidden="true"></span>Phase %s</span>'
                     '<span class="pt">%s</span><span class="ps">%s</span></li>'
                     % (esc(state), esc(pid), esc(name), esc(STATE_LABEL.get(state, state))))
    body = '<p>%d of 12 phases done.</p><ol class="timeline">%s</ol>' % (done, "".join(items))
    note = "As recorded in wp2next.json. <code>wp2next status</code> checks each phase against the repo."
    return section("phases", "Phases", body, note)


def sec_parity(project, parity):
    mode = (project or {}).get("mode") or "pixel"
    parts = []
    so = (project or {}).get("parity") or {}
    signed = so.get("signedOff") if isinstance(so, dict) else None
    if isinstance(signed, dict) and signed.get("date"):
        parts.append("<p>%s on %s%s.</p>" % (badge("Signed off", "good"), esc(signed.get("date")),
                                             (" by " + esc(signed.get("by"))) if signed.get("by") else ""))
    elif project and mode != "facelift":
        parts.append("<p>%s</p>" % badge("Not signed off", "warn"))

    rows, probes = parity["rows"], parity["probes"]
    if rows or probes:
        widths, pages, cells = set(), [], {}
        for r in rows or []:
            if not isinstance(r, dict):
                continue
            page, width = str(r.get("page")), str(r.get("width"))
            widths.add(width)
            if page not in pages:
                pages.append(page)
            cells.setdefault((page, width), {})["px"] = r
        for (page, width), c in (probes or {}).items():
            widths.add(width)
            if page not in pages:
                pages.append(page)
            cells.setdefault((page, width), {})["probe"] = c
        widths = sorted(widths, key=lambda w: num(w) or 0)
        trs, fails = [], 0
        for page in pages:
            tds = ['<th scope="row">%s</th>' % esc(page)]
            for w in widths:
                c = cells.get((page, w))
                if not c:
                    tds.append('<td class="na">–</td>')
                    continue
                bits, bad = [], False
                px = c.get("px")
                if px:
                    dh = (num(px.get("nextH")) or 0) - (num(px.get("wpH")) or 0)
                    dp = num(px.get("diffPct"))
                    bad |= dh != 0 or (dp is not None and dp > 1)
                    bits.append("%s%% px" % ("–" if dp is None else ("%g" % dp)))
                    bits.append("Δh %+d" % dh)
                pr = c.get("probe")
                if pr:
                    if not pr["captured"]:
                        bits.append("not captured")
                        bad = True
                    else:
                        bad |= pr["off"] > 0
                        bits.append("%d probe%s off" % (pr["off"], "" if pr["off"] == 1 else "s"))
                        if not px and pr["height"] and pr["height"][0] != pr["height"][1]:
                            bad = True
                            bits.append("height differs")
                fails += bad
                tds.append('<td class="%s">%s<span class="sr"> (%s)</span></td>'
                           % ("bad" if bad else "ok", "<br>".join(esc(b) for b in bits), "needs work" if bad else "matches"))
            trs.append(tds)
        parts.append("<p>%d of %d page × width cells need work. Target (pixel mode): equal document height and probe "
                     "boxes within 0.5 px. Pixel diff over 1%% is flagged for review.</p>" % (fails, sum(len(t) - 1 for t in trs)))
        parts.append(table("Parity by page and width", ["Page"] + ["%s px" % esc(w) for w in widths], trs, "grid"))
    elif mode != "facelift":
        how = "Run <code>pnpm parity</code> in apps/web (phase 9)."
        if parity["baselineWidths"]:
            how = "Baseline captured at %s px. %s" % (esc(", ".join(parity["baselineWidths"])), how)
        parts.append(not_run("Pixel parity.", how))

    content = parity["content"]
    if content:
        trs, bad = [], 0
        for r in content:
            if not isinstance(r, dict):
                continue
            probs = r.get("problems") or []
            bad += bool(probs)
            trs.append(['<th scope="row">%s</th>' % esc(r.get("path")), "<td>%s</td>" % esc(r.get("status")),
                        '<td class="%s">%s</td>' % ("bad" if probs else "ok", esc("; ".join(map(str, probs[:4])) or "OK"))])
        parts.append("<p>%d of %d pages at content parity.</p>" % (len(trs) - bad, len(trs)))
        parts.append(table("Content parity (facelift)", ["Page", "Status", "Result"], trs))
    elif mode == "facelift":
        parts.append(not_run("Content parity.", "Run <code>apps/web/scripts/content-parity.py</code> (facelift step 7)."))
    return section("parity", "Parity", "".join(parts), ("Mode: %s." % esc(MODES.get(mode, mode))) if project else "")


def sec_lighthouse(lh_runs, before, after):
    if not lh_runs:
        return section("lighthouse", "Lighthouse", not_run(
            "No Lighthouse runs in .wp2next/lighthouse/.",
            "Baseline WordPress in phase 4: <code>node &lt;skill&gt;/scripts/lighthouse.mjs --base &lt;wp url&gt; --label wp</code>; the Next production build in phase 9 or 12 with <code>--label next</code>.")), []
    parts = []
    blockers = []

    def run_line(r, name):
        if not r:
            return "<li>%s: %s</li>" % (esc(name), badge("not run yet", "none"))
        d = r["data"]
        return "<li>%s: label %s, %s, %s, %s run(s) each <span class=\"muted\">(%s)</span></li>" % (
            esc(name), code(r["label"]), esc(r["date"] or "?"), esc(d.get("base") or ""), esc(d.get("runs", "?")), esc(r["file"]))
    parts.append('<ul class="facts">%s%s</ul>' % (run_line(before, "WordPress"), run_line(after, "Next")))

    for form in FORMS:
        bm = lh_medians(before["data"], form) if before else {}
        am = lh_medians(after["data"], form) if after else {}
        if not any(v is not None for v in list(bm.values()) + list(am.values())):
            continue
        rings = []
        for key, label in LH_CATS:
            main = am.get(key) if after else bm.get(key)
            dh = ""
            if before and after:
                flag = regression(key, bm.get(key), am.get(key))
                d = fmt_delta(key, bm.get(key), am.get(key))
                if d:
                    dh = '<span class="delta %s">%s vs WP%s</span>' % (flag or "same", esc(d), " · blocks launch" if flag == "blocker" else "")
                if flag == "blocker":
                    blockers.append("%s %s" % (form, label))
            rings.append(ring(main, label, dh))
        trs = []
        for key, label in [(c, l) for c, l in LH_CATS] + [(m, l) for m, l, _ in LH_METRICS]:
            b, a = bm.get(key), am.get(key)
            flag = regression(key, b, a)
            trs.append(['<th scope="row">%s</th>' % esc(label), "<td>%s</td>" % esc(fmt_metric(key, b)),
                        "<td>%s</td>" % esc(fmt_metric(key, a)),
                        '<td class="%s">%s%s</td>' % (flag or "", esc(fmt_delta(key, b, a)),
                                                      {"blocker": " ⛔ blocks launch", "worse": " ▼ regression", "better": " ▲"}.get(flag, ""))])
        parts.append('<h3>%s</h3><div class="rings">%s</div>' % (esc(form.capitalize()), "".join(rings)))
        parts.append(table("%s medians across pages" % form.capitalize(), ["Metric", "WordPress", "Next", "Change"], trs))

    # Per-page detail
    if before or after:
        pages = []
        for r in (before, after):
            for p in (r["data"]["pages"] if r else {}):
                if p not in pages:
                    pages.append(p)
        trs = []
        for p in pages[:300]:
            for form in FORMS:
                b = ((before["data"]["pages"].get(p) if before else None) or {}).get(form) or {}
                a = ((after["data"]["pages"].get(p) if after else None) or {}).get(form) or {}
                if not b and not a:
                    continue
                tds = ['<th scope="row">%s <span class="muted">%s</span></th>' % (esc(p), esc(form))]
                for key, label in LH_CATS:
                    flag = regression(key, b.get(key), a.get(key))
                    if flag == "blocker":
                        blockers.append("%s %s on %s" % (form, label, p))
                    tds.append('<td class="%s">%s → %s</td>' % (flag or "", esc(fmt_metric(key, b.get(key))), esc(fmt_metric(key, a.get(key)))))
                for key in ("lcp", "cls", "tbt"):
                    flag = regression(key, b.get(key), a.get(key))
                    tds.append('<td class="%s">%s → %s</td>' % (flag or "", esc(fmt_metric(key, b.get(key))), esc(fmt_metric(key, a.get(key)))))
                err = a.get("error") or b.get("error")
                if err:
                    tds[0] = tds[0][:-5] + '<br><span class="muted">%s</span></th>' % esc(str(err)[:120])
                trs.append(tds)
        if trs:
            parts.append("<details><summary>Every page (WordPress → Next)</summary>%s</details>" % table(
                "Lighthouse per page, WordPress → Next", ["Page", "Perf", "A11y", "BP", "SEO", "LCP", "CLS", "TBT"], trs, "grid"))
    if blockers:
        parts.insert(0, '<p class="alert" role="alert">Launch gate: %s dropped below WordPress.</p>' % esc(", ".join(blockers)))
    others = [r for r in lh_runs if r is not before and r is not after]
    if others:
        parts.append("<details><summary>Older runs (%d)</summary><ul>%s</ul></details>" % (
            len(others), "".join("<li>%s · %s</li>" % (esc(r["label"]), esc(r["date"] or r["file"])) for r in reversed(others[-30:]))))
    note = ("Lab data, median of runs. Next = the newest <code>next*</code> run by date (not a "
            "<code>next-pre-*</code> baseline); WordPress = the newest <code>wp</code> run. INP needs real visitors, so it "
            "shows only when PageSpeed field data was fetched (<code>--psi</code>). Accessibility or SEO lower than "
            "WordPress blocks launch.")
    return section("lighthouse", "Lighthouse: WordPress vs Next", "".join(parts), note), blockers


def sec_compliance(project, comp_reports, comp_latest):
    if not comp_reports:
        return section("compliance", "Compliance", not_run("No scan in .compliance/reports/.", "Run <code>wp2next compliance</code> (not legal advice).")), 0
    parts, high_open = [], 0
    rows = []
    order = sorted(comp_latest.values(), key=lambda r: (r["date"], r["mtime"]))
    for r in order:
        s = r["data"].get("summary") or {}
        counts = {k: int(num(s.get(k)) or 0) for k in SEVERITIES} if s else {
            k: sum(1 for f in r["data"]["findings"] if isinstance(f, dict) and f.get("severity") == k) for k in SEVERITIES}
        rows.append(['<th scope="row">%s</th>' % esc(r["date"]), "<td>%s</td>" % esc(r["label"] or "–"),
                     "<td>%s</td>" % esc(r["data"].get("base", ""))] +
                    ['<td class="%s">%d</td>' % ("sev-" + k if counts[k] else "", counts[k]) for k in SEVERITIES])
    parts.append(table("Latest scan per label", ["Date", "Label", "Site", "High", "Medium", "Low", "Info"], rows))
    latest = order[-1]
    findings = [f for f in latest["data"]["findings"] if isinstance(f, dict)]
    high_open = sum(1 for f in findings if f.get("severity") == "high")
    total = sum(1 for f in findings) or 1
    bar = []
    for k in SEVERITIES:
        n = sum(1 for f in findings if f.get("severity") == k)
        if n:
            bar.append('<span class="seg sev-%s" style="flex:%d" title="%s: %d"></span>' % (k, n, k, n))
    if bar:
        parts.append('<div class="sevbar" role="img" aria-label="Latest scan: %s">%s</div>' % (
            esc(", ".join("%d %s" % (sum(1 for f in findings if f.get("severity") == k), k) for k in SEVERITIES)), "".join(bar)))
    top = [f for f in findings if f.get("severity") in ("high", "medium")]
    if top:
        trs = [['<td class="sev-%s">%s</td>' % (esc(f.get("severity")), esc(f.get("severity"))),
                '<th scope="row">%s</th>' % esc(f.get("id", "")), "<td>%s</td>" % esc(f.get("category", "")),
                "<td>%s%s</td>" % (esc(str(f.get("finding", ""))[:220]), " " + badge("needs a person", "warn") if f.get("confidence") == "needs-human" else "")]
               for f in top[:25]]
        more = len(top) - 25
        parts.append(table("High and medium findings in the latest scan (%s)" % latest["file"], ["Severity", "ID", "Area", "Finding"], trs))
        if more > 0:
            parts.append('<p class="muted">and %d more in %s</p>' % (more, esc(latest["file"])))
    ls = ((project or {}).get("compliance") or {}).get("lastScan")
    if ls and ls != latest["date"]:
        parts.append('<p class="muted">wp2next.json compliance.lastScan is %s; the newest report is %s.</p>' % (esc(ls), esc(latest["date"])))
    note = "Automated scan plus a checklist. Not legal advice. Full report: <code>.compliance/reports/%s</code>." % esc(latest["file"][:-5] + ".md")
    return section("compliance", "Compliance", "".join(parts), note), high_open


def sec_tracking(project):
    t = (project or {}).get("tracking")
    if not isinstance(t, dict) or not t:
        return section("tracking", "Tracking", not_run("No tracking stack in wp2next.json.", "Chosen in the migrate interview; <code>wp2next tracking</code> builds it."))

    def isset(v):
        return badge("set", "good") if (isinstance(v, str) and v.strip()) else badge("missing", "warn")
    a = t.get("analytics")
    analytics = ", ".join(a) if isinstance(a, list) else (a or "–")
    tm = t.get("tagManager") or "–"
    sc = t.get("searchConsole") or {}
    scs = ", ".join(k.capitalize() for k in ("google", "bing") if isinstance(sc, dict) and sc.get(k)) or "none"
    cmp = t.get("cmp") or {}
    if isinstance(cmp, str):
        cmp = {"provider": cmp}
    rows = [
        ['<th scope="row">Analytics</th>', "<td>%s%s</td>" % (esc(analytics), (" · GA4 ID " + isset(t.get("ga4"))) if "ga4" in str(analytics) else "")],
        ['<th scope="row">Tag manager</th>', "<td>%s%s</td>" % (esc(tm), (" · container ID " + isset(t.get("gtm"))) if tm == "gtm" else "")],
        ['<th scope="row">Search consoles</th>', "<td>%s%s</td>" % (esc(scs), (" · Google property " + isset(t.get("gscProperty"))) if isinstance(sc, dict) and sc.get("google") else "")],
        ['<th scope="row">Consent</th>', "<td>%s</td>" % esc(t.get("consent") or "–")],
        ['<th scope="row">Consent platform</th>', "<td>%s%s%s</td>" % (
            esc(cmp.get("provider") or "not chosen"),
            (" · site key " + isset(cmp.get("id"))) if cmp.get("provider") not in (None, "", "none") else "",
            " · Google-certified" if cmp.get("googleCertified") else "")],
    ]
    tags = t.get("tags") or {}
    for k, v in (tags.items() if isinstance(tags, dict) else []):
        rows.append(['<th scope="row">Tag: %s</th>' % esc(k), "<td>ID %s</td>" % isset((v or {}).get("id") if isinstance(v, dict) else v)])
    return section("tracking", "Tracking", table("Tracking stack", ["Item", "State"], rows), "IDs are not shown here, only whether they are set.")


def sec_handoff(project):
    h = (project or {}).get("handoff")
    if not isinstance(h, dict):
        return section("handoff", "Handoff", not_run("Handoff not started.", "Run <code>wp2next handoff</code> after phase 11."))
    cl = h.get("checklist") or {}
    items = []
    for k, v in (cl.items() if isinstance(cl, dict) else []):
        if isinstance(v, dict):
            state = v.get("state") or ("done" if v.get("done") else "todo")
            items.append((k, state, v.get("date") or "", v.get("note") or ""))
        else:
            items.append((k, "done" if v is True else "todo", "", ""))
    applicable = [i for i in items if i[1] != "n/a"]
    done = sum(1 for i in applicable if i[1] in ("done", "skipped"))
    status = h.get("status") or "not-started"
    parts = ["<p>Status: %s · %d of %d steps done%s</p>" % (
        badge(status, "good" if status == "done" else ("warn" if status == "in-progress" else "none")), done, len(applicable),
        (" · support until " + esc(h.get("supportUntil"))) if h.get("supportUntil") else "")]
    if applicable:
        pct = 100.0 * done / len(applicable)
        parts.append('<div class="bar" role="img" aria-label="%d percent of handoff steps done"><span style="width:%.1f%%"></span></div>' % (round(pct), pct))
    if items:
        kinds = {"done": "good", "skipped": "none", "n/a": "none", "blocked": "bad", "todo": "warn"}
        trs = [['<th scope="row">%s</th>' % esc(k), "<td>%s</td>" % badge(s, kinds.get(s, "none")), "<td>%s</td>" % esc(d), "<td>%s</td>" % esc(n[:160])]
               for k, s, d, n in items]
        parts.append(table("Handoff checklist", ["Step", "State", "Date", "Note"], trs))
    else:
        parts.append(not_run("No checklist yet.", "<code>wp2next handoff</code> seeds it."))
    return section("handoff", "Handoff", "".join(parts))


REPORT_TEXT = {
    "not-asked": ("not asked yet", "none"),
    "declined": ("declined", "none"),
    "pending": ("pending: approved, not sent yet", "warn"),
    "sent": ("sent", "good"),
}


def sec_report(project):
    """Opt-in completion count (references/commands/report.md). The report ID and issue link are not shown."""
    r = (project or {}).get("report")
    r = r if isinstance(r, dict) else {}
    status = r.get("status") or "not-asked"
    text, kind = REPORT_TEXT.get(status, (status, "none"))
    facts = ["Completion count: %s" % badge(text, kind)]
    if r.get("mode") and status in ("sent", "pending"):
        facts.append(esc(r["mode"]))
    if status == "sent" and r.get("sentAt"):
        facts.append("on %s" % esc(str(r["sentAt"])[:10]))
    how = ""
    if status in ("not-asked", "pending"):
        how = ('<p class="muted">Optional. <code>wp2next report</code> counts this migration on the wp2next '
               'website once it is complete; it sends no client data.</p>')
    return section("report", "Completion report", "<p>%s</p>%s" % (" · ".join(facts), how))


def sec_departures(project):
    deps = (project or {}).get("departures") or []
    deps = [deps] if isinstance(deps, (str, dict)) else (deps if isinstance(deps, list) else [])
    if not deps:
        return section("departures", "Departures from WordPress", '<p class="empty">None recorded.</p>')
    trs = []
    for d in deps:
        if isinstance(d, dict):
            trs.append(['<th scope="row">%s</th>' % esc(d.get("what", "")), "<td>%s</td>" % esc(d.get("why", "")),
                        "<td>%s</td>" % esc(d.get("approvedBy", "")), "<td>%s</td>" % esc(d.get("date", ""))])
        else:
            trs.append(['<th scope="row">%s</th>' % esc(d), "<td></td><td></td><td></td>"])
    return section("departures", "Departures from WordPress", table("Intentional differences", ["What", "Why", "Approved by", "Date"], trs))


def sec_quality(root):
    d = root / ".impeccable" / "reports"
    files = sorted(p.name for p in d.glob("*.md")) if d.is_dir() else []
    if not files:
        return section("quality", "Design reviews", not_run("No impeccable reports.", "<code>wp2next critique</code> and <code>wp2next audit</code> (phase 10)."))
    return section("quality", "Design reviews", "<ul>%s</ul>" % "".join("<li>%s</li>" % code(f) for f in files[-10:]),
                   "Newest %d of %d in .impeccable/reports/." % (min(10, len(files)), len(files)))


# Brand --------------------------------------------------------------------------------
CLOSED_RE = re.compile(r"^(approved|closed|done|signed|signed[ -]?off|accepted|confirmed|resolved|rejected|declined|"
                       r"withdrawn|n/?a|retired|complete|completed|released)\b", re.I)
HEX_RE = re.compile(r"^#[0-9A-Fa-f]{6}$|^#[0-9A-Fa-f]{3}$")


def lst(v):
    return v if isinstance(v, list) else []


def clean_status(s):
    return re.sub(r"[*_`~✅❌⏳✔✓]+", "", str(s or "")).strip()


def is_closed(status):
    return bool(CLOSED_RE.match(clean_status(status)))


def md_tables(text):
    """Yield (header cells, [row cells]) for each pipe table in a Markdown text."""
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        if lines[i].strip().startswith("|") and i + 1 < len(lines) and re.match(r"^\s*\|?\s*:?-{2,}", lines[i + 1]):
            head = [c.strip() for c in lines[i].strip().strip("|").split("|")]
            rows = []
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                i += 1
            yield head, rows
        else:
            i += 1


def load_brand(root):
    brands = []
    for d in (root / "packages" / "brand" / "brands", root / "scripts" / "brand" / "brands"):
        for f in sorted(d.glob("*.json")) if d.is_dir() else []:
            data = load_json(f)
            if isinstance(data, dict):
                brands.append({"file": str(f.relative_to(root)), "data": data})
    signoff = None
    sf = root / "docs" / "brand-signoff.md"
    if sf.is_file():
        try:
            text = sf.read_text(encoding="utf-8")
        except OSError:
            text = ""
        rows = []
        for head, body in md_tables(text):
            low = [h.lower() for h in head]
            if "status" not in low:
                continue
            si = low.index("status")
            ii = low.index("item") if "item" in low else (1 if len(head) > 1 else 0)
            ki = low.index("kind") if "kind" in low else None
            for r in body:
                if not any(c for c in r):
                    continue
                cell = lambda j: r[j] if j is not None and j < len(r) else ""
                rows.append({"item": cell(ii), "kind": cell(ki), "status": clean_status(cell(si))})
        signoff = rows
    return brands, signoff


def route_text(v):
    v = v if v in ("on", "off") else "auto"
    return {"on": "on everywhere (production too)", "off": "off everywhere",
            "auto": "auto: on in development and preview, off in production"}[v]


def sec_brand(project, root):
    brands, signoff = load_brand(root)
    routes = (project or {}).get("routes")
    routes = routes if isinstance(routes, dict) else {}
    parts = []
    if not brands and signoff is None:
        parts.append(not_run("No brand package (packages/brand/brands/*.json).",
                             "Seeded in migrate phase 5 from the WordPress logo, colors and fonts (<code>references/brand.md</code>)."))
    for b in brands:
        d = b["data"]
        ed = d.get("edition") if isinstance(d.get("edition"), dict) else ({"version": d["edition"]} if isinstance(d.get("edition"), str) else {})
        status = str(ed.get("status") or "Proposed")
        so = [x for x in lst(d.get("signOff")) if isinstance(x, dict)]
        so_open = [x for x in so if not is_closed(x.get("status"))]
        types = [t for t in lst(d.get("type")) if isinstance(t, dict)]
        # brand.schema.json license enum: unconfirmed | confirmed | open-source | system. Only
        # "unconfirmed" (or no value) still needs checking.
        unconfirmed = [t for t in types if clean_status(t.get("license")).strip().lower() in ("", "unconfirmed")]
        colors = [c for c in lst(d.get("colors")) if isinstance(c, dict)]
        sw = "".join('<span class="sw" style="background:%s" title="%s"></span>' % (c["hex"], esc(c.get("name") or c.get("key") or ""))
                     for c in colors[:16] if isinstance(c.get("hex"), str) and HEX_RE.match(c["hex"]))
        rows = [
            ['<th scope="row">Edition</th>', "<td>%s %s %s</td>" % (esc(ed.get("version") or "–"), esc(ed.get("date") or ""),
                                                                  badge(status, "good" if re.match(r"(?i)approved|released|final", status) else "warn"))],
            ['<th scope="row">Colors</th>', "<td>%d %s</td>" % (len(colors), ('<span class="sws" aria-hidden="true">%s</span>' % sw) if sw else "")],
            ['<th scope="row">Typefaces</th>', "<td>%d%s</td>" % (len(types), (" · " + badge("%d license(s) unconfirmed" % len(unconfirmed), "warn")) if unconfirmed else "")],
            ['<th scope="row">Marks</th>', "<td>%d in use · %d retired</td>" % (len(lst(d.get("marks"))), len(lst(d.get("retired"))))],
            ['<th scope="row">Sign-off (in JSON)</th>', "<td>%d open · %d closed</td>" % (len(so_open), len(so) - len(so_open))],
        ]
        parts.append(table("Brand: %s" % (d.get("name") or d.get("slug") or b["file"]), ["Item", "State"], rows))
    if signoff is not None:
        open_rows = [r for r in signoff if not is_closed(r["status"])]
        parts.append("<p>Sign-off sheet <code>docs/brand-signoff.md</code>: %s · %d closed.</p>" % (
            badge("%d open" % len(open_rows), "warn" if open_rows else "good"), len(signoff) - len(open_rows)))
        if open_rows:
            trs = [['<th scope="row">%s</th>' % esc(r["item"][:120]), "<td>%s</td>" % esc(r["kind"]), "<td>%s</td>" % esc(r["status"] or "open")]
                   for r in open_rows[:12]]
            parts.append(table("Open before release", ["Item", "Kind", "Status"], trs))
            parts.append('<p class="muted">Release (guide shared outside, a revised mark used, the site aligned in production) waits for these rows.</p>')
    elif brands:
        parts.append('<p class="muted">No <code>docs/brand-signoff.md</code> yet (template: <code>references/brand/brand-signoff.md</code>).</p>')
    rl = "<p>Internal routes: <code>/brand/</code> %s · <code>/components/</code> %s. Both are noindex and never in the sitemap.</p>" % (
        esc(route_text(routes.get("brand"))), esc(route_text(routes.get("components"))))
    return section("brand", "Brand", "".join(parts) + rl,
                   "Env switches <code>WP2NEXT_BRAND_ROUTE</code> / <code>WP2NEXT_COMPONENTS_ROUTE</code> (on/off) override the defaults.")


# Forms --------------------------------------------------------------------------------
DEST_LABEL = {"resend": "Email (Resend)", "hubspot": "HubSpot", "monday": "monday.com", "webhook": "Webhook"}


def form_destinations(project):
    f = (project or {}).get("forms")
    f = f if isinstance(f, dict) else {}
    dest = f.get("destinations")
    if not isinstance(dest, list) or not dest:
        p = f.get("provider")
        dest = p if isinstance(p, list) else ([p] if isinstance(p, str) and p else [])
    return f, [str(x) for x in dest if x]


def sec_forms(project):
    f, dest = form_destinations(project)
    if not dest:
        return section("forms", "Forms", not_run("No form destinations in wp2next.json.", "Chosen in the migrate interview (<code>forms.destinations</code>)."))
    rows = []
    for i, d in enumerate(dest, 1):
        text, extra = "", ""
        if d == "resend":
            text = "Safety net: every lead is emailed. Sender and recipients live in the secret store and Vercel env."
        elif d == "hubspot":
            hs = f.get("hubspot") if isinstance(f.get("hubspot"), dict) else {}
            m = hs.get("forms") if isinstance(hs.get("forms"), dict) else {}
            modes = {}
            for v in m.values():
                mode = str(v.get("mode", "form")) if isinstance(v, dict) else "form"
                modes[mode] = modes.get(mode, 0) + 1
            text = "%d form(s) mapped" % len(m)
            if modes:
                text += " (" + ", ".join("%d %s" % (n, k) for k, n in sorted(modes.items())) + ")"
            if m:
                text += ": " + ", ".join(sorted(m.keys())[:8])
            else:
                extra = " " + badge("no forms mapped", "warn")
        elif d == "monday":
            mo = f.get("monday") if isinstance(f.get("monday"), dict) else {}
            m = mo.get("boards") if isinstance(mo.get("boards"), dict) else {}
            text = "%d form type(s) mapped to boards" % len(m)
            if m:
                text += ": " + ", ".join(sorted(m.keys())[:8])
            else:
                extra = " " + badge("no boards mapped", "warn")
        elif d == "webhook":
            text = "URL and token live in the secret store."
        rows.append(['<th scope="row">%d. %s</th>' % (i, esc(DEST_LABEL.get(d, d))), "<td>%s%s</td>" % (esc(text), extra)])
    parts = [table("Where form submissions go, in order", ["Destination", "Detail"], rows)]
    if "resend" not in dest:
        parts.append('<p>%s A CRM-only setup returns an error to the visitor when the CRM fails, so they can retry.</p>' % badge("No email safety net", "warn"))
    else:
        parts.append('<p class="muted">A submission counts as sent when the email goes out; a failed CRM write is logged and reported, the lead is not lost.</p>')
    if f.get("provider") and not isinstance(f.get("destinations"), list):
        parts.append('<p class="muted">Read from the older <code>forms.provider</code> key; <code>config.py validate</code> migrates it to <code>forms.destinations</code>.</p>')
    return section("forms", "Forms", "".join(parts), "IDs, recipients and keys are not shown.")


# SEO ----------------------------------------------------------------------------------
DATE_IN_NAME = re.compile(r"(\d{4}-\d{2}-\d{2})")


def count_of(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return int(v)
    if isinstance(v, (list, dict)):
        return len(v)
    return None


SEO_MODE_PREFIXES = ("parity", "extract", "audit", "aeo")
SEO_MODE_ALIASES = {"compare": "parity", "extract": "audit"}


def load_seo(root):
    d = root / ".wp2next" / "seo"
    reports = []
    for f in sorted(d.glob("*.json")) if d.is_dir() else []:
        data = load_json(f)
        if not isinstance(data, dict):
            continue
        # seo-scan.mjs writes parity-<date>.json (mode "compare") and extract-<date>.json (mode
        # "extract", used by `seo audit`); the agent may add audit-/aeo- reports. The filename prefix
        # wins over data["mode"]; both are normalized to the dashboard's names (parity, audit, aeo).
        prefix = f.stem.split("-")[0].lower()
        mode = prefix if prefix in SEO_MODE_PREFIXES else str(data.get("mode") or prefix).lower()
        mode = SEO_MODE_ALIASES.get(mode, mode)
        m = DATE_IN_NAME.search(f.name)
        date = str(data.get("date") or (m.group(1) if m else ""))[:10]
        summary = data.get("summary") if isinstance(data.get("summary"), dict) else {}
        counts = data.get("counts") if isinstance(data.get("counts"), dict) else {}
        if not summary and counts:
            summary = counts
        pages = data.get("pagesScanned") if isinstance(data.get("pagesScanned"), int) else \
            next((data[k] for k in ("pages", "urls", "rows", "results") if isinstance(data.get(k), (list, dict))), None)
        blockers = next((count_of(x) for x in (summary.get("blockers"), counts.get("blocker"), data.get("blockers"))
                         if count_of(x) is not None), None)
        items = next((data[k] for k in ("findings", "issues") if isinstance(data.get(k), list)), [])
        if blockers is None:
            blockers = sum(1 for x in items if isinstance(x, dict) and str(x.get("severity", "")).lower() in ("blocker", "high"))
        reports.append({"file": f.name, "mode": mode, "date": date, "mtime": f.stat().st_mtime, "summary": summary,
                        "pages": count_of(pages), "blockers": blockers or 0, "items": items})
    reports.sort(key=lambda r: (r["date"], r["mtime"]))
    latest = {}
    for r in reports:
        latest[r["mode"]] = r
    return latest


def sec_seo(project, seo_latest):
    cfg = (project or {}).get("seo")
    cfg = cfg if isinstance(cfg, dict) else {}
    parts = []
    if not seo_latest:
        parts.append(not_run("No SEO report in .wp2next/seo/.",
                             "<code>wp2next seo parity</code> compares every page with WordPress before launch; <code>seo audit</code> and <code>seo aeo</code> after."))
    else:
        trs = []
        for mode in sorted(seo_latest, key=lambda k: {"parity": 0, "audit": 1, "aeo": 2}.get(k, 9)):
            r = seo_latest[mode]
            nums = ", ".join("%s %s" % (esc(k), esc(v)) for k, v in list(r["summary"].items())[:8]
                             if isinstance(v, (int, float)) and not isinstance(v, bool))
            trs.append(['<th scope="row">%s</th>' % esc(mode), "<td>%s</td>" % esc(r["date"] or "?"),
                        "<td>%s</td>" % ("–" if r["pages"] is None else r["pages"]),
                        '<td class="%s">%d</td>' % ("bad" if r["blockers"] else "ok", r["blockers"]),
                        "<td>%s</td>" % (nums or "–"), '<td><span class="muted">%s</span></td>' % esc(r["file"])])
        parts.append(table("Newest SEO report per mode", ["Mode", "Date", "Pages", "Blockers", "Summary", "File"], trs))
        par = seo_latest.get("parity")
        if par and par["blockers"]:
            parts.append('<p class="alert" role="alert">SEO parity: %d blocker(s). Fix, or approve each as a departure, before launch.</p>' % par["blockers"])
    facts = []
    if cfg.get("aiCrawlers"):
        facts.append("AI crawler policy: %s" % esc(cfg["aiCrawlers"]))
    for k, label in (("llmsTxt", "llms.txt"), ("indexNow", "IndexNow")):
        if k in cfg:
            facts.append("%s: %s" % (label, "on" if cfg.get(k) else "off"))
    for k, label in (("lastParity", "last parity"), ("lastAudit", "last audit")):
        if cfg.get(k):
            facts.append("%s %s" % (label, esc(cfg[k])))
    if facts:
        parts.append('<p class="muted">%s</p>' % " · ".join(facts))
    return section("seo", "SEO and answer engines", "".join(parts))


# Content ------------------------------------------------------------------------------
def md_summary(text):
    """[(H2 heading, item count)] where items are bullets or table body rows."""
    out, cur, n = [], None, 0
    in_table = 0
    for line in text.splitlines():
        if line.startswith("## "):
            if cur is not None:
                out.append((cur, n))
            cur, n, in_table = line[3:].strip(), 0, 0
            continue
        s = line.strip()
        if re.match(r"^([-*]|\d+\.)\s+", s):
            n += 1
        elif s.startswith("|"):
            in_table += 1
            if in_table > 2:
                n += 1
        else:
            in_table = 0
    if cur is not None:
        out.append((cur, n))
    return out


def sec_content(project, root):
    cfg = (project or {}).get("content")
    cfg = cfg if isinstance(cfg, dict) else {}
    d = root / ".wp2next" / "content"
    audits = sorted((p for p in d.glob("audit-*.md")), key=lambda p: (DATE_IN_NAME.search(p.name).group(1) if DATE_IN_NAME.search(p.name) else "", p.stat().st_mtime)) if d.is_dir() else []
    voice = cfg.get("voiceGuide") or "docs/content/voice.md"
    has_voice = (root / voice).is_file() if isinstance(voice, str) and not os.path.isabs(voice) and ".." not in voice else False
    parts = []
    if not audits:
        parts.append(not_run("No content audit in .wp2next/content/.", "<code>wp2next content audit</code> (read-only)."))
    else:
        f = audits[-1]
        try:
            summ = md_summary(f.read_text(encoding="utf-8"))
        except OSError:
            summ = []
        parts.append("<p>Newest audit: <code>%s</code>%s.</p>" % (esc(f.name), (" (%d older)" % (len(audits) - 1)) if len(audits) > 1 else ""))
        if summ:
            trs = [['<th scope="row">%s</th>' % esc(h[:100]), "<td>%d</td>" % n] for h, n in summ[:12]]
            parts.append(table("Audit sections", ["Section", "Items"], trs))
    parts.append("<p>Voice guide %s: %s</p>" % (code(voice), badge("written", "good") if has_voice else badge("not yet", "none")))
    return section("content", "Content", "".join(parts), "Content edits are saved as Sanity drafts; the client reviews and publishes them in Studio.")


# Optimize -----------------------------------------------------------------------------
def sec_optimize(project, root):
    d = root / ".wp2next" / "optimize"
    files = [p for p in d.iterdir() if p.is_file() and p.suffix in (".md", ".csv", ".json") and p.name != "ignore.md"] if d.is_dir() else []

    def key(p):
        m = DATE_IN_NAME.search(p.name)
        return (m.group(1) if m else "", p.stat().st_mtime)
    files.sort(key=key, reverse=True)
    last = ((project or {}).get("optimize") or {}).get("lastRun") if isinstance((project or {}).get("optimize"), dict) else None
    if not files:
        return section("optimize", "Optimize reports", not_run(
            "No optimize reports in .wp2next/optimize/.",
            "Offered once parity is signed off: <code>wp2next optimize</code> (ia, redirects, structure and the companion reviews)."))
    trs = []
    for p in files[:15]:
        m = DATE_IN_NAME.search(p.name)
        area = DATE_IN_NAME.sub("", p.stem).strip("-_") or "report"
        trs.append(['<th scope="row">%s</th>' % esc(area), "<td>%s</td>" % esc(m.group(1) if m else ""), "<td>%s</td>" % code(p.name)])
    parts = [table("Newest reports", ["Area", "Date", "File"], trs)]
    if len(files) > 15:
        parts.append('<p class="muted">and %d older.</p>' % (len(files) - 15))
    ig = d / "ignore.md"
    if ig.is_file():
        try:
            n = sum(1 for l in ig.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#"))
            parts.append('<p class="muted">%d finding(s) rejected or deferred (ignore.md).</p>' % n)
        except OSError:
            pass
    return section("optimize", "Optimize reports", "".join(parts), ("Last run %s." % esc(last)) if last else "")


# --------------------------------------------------------------------------------------
# Page
# --------------------------------------------------------------------------------------
CSS = """
:root{--bg:#f7f7f5;--surface:#fff;--text:#1b1d21;--muted:#5d6470;--line:#dfe1e5;--accent:#2f5bd3;
--good:#1e7a46;--good-bg:#e3f4ea;--warn:#8a5a00;--warn-bg:#fbf0d9;--bad:#b3261e;--bad-bg:#fbe5e3;--none:#5d6470;--none-bg:#eceef1;
--high:#b3261e;--medium:#c26a00;--low:#7a7f87;--info:#a9b0ba;--radius:10px}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#121417;--surface:#1b1e23;--text:#e8eaed;--muted:#9aa2ad;--line:#2e333a;--accent:#8aa8ff;
--good:#6fd39a;--good-bg:#173527;--warn:#f0c062;--warn-bg:#3a2e12;--bad:#ff8a80;--bad-bg:#3d1a18;--none:#9aa2ad;--none-bg:#262a30;
--high:#ff8a80;--medium:#f0a35a;--low:#9aa2ad;--info:#5d6470}}
:root[data-theme="dark"]{--bg:#121417;--surface:#1b1e23;--text:#e8eaed;--muted:#9aa2ad;--line:#2e333a;--accent:#8aa8ff;
--good:#6fd39a;--good-bg:#173527;--warn:#f0c062;--warn-bg:#3a2e12;--bad:#ff8a80;--bad-bg:#3d1a18;--none:#9aa2ad;--none-bg:#262a30;
--high:#ff8a80;--medium:#f0a35a;--low:#9aa2ad;--info:#5d6470}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:1100px;margin:0 auto;padding:16px}
header.top{padding:20px 16px;background:var(--surface);border-bottom:1px solid var(--line)}
header.top .in{max-width:1100px;margin:0 auto}
h1{font-size:1.5rem;line-height:1.25;margin:0 0 6px}
h2{font-size:1.15rem;margin:0 0 10px}
h3{font-size:1rem;margin:18px 0 8px}
section{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:16px;margin:16px 0;min-width:0}
.meta{color:var(--muted);margin:0 0 12px}
.meta span+span::before{content:" · "}
.next{border-left:4px solid var(--accent);padding:10px 12px;background:var(--bg);border-radius:6px}
.next p{margin:0}
.next code{font-weight:600}
nav.toc{margin-top:12px;display:flex;flex-wrap:wrap;gap:6px 14px;font-size:.9rem}
a{color:var(--accent)}
code{font:.88em ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:var(--bg);padding:1px 4px;border-radius:4px;overflow-wrap:anywhere}
.note,.muted{color:var(--muted);font-size:.9rem}
.note{margin:-4px 0 12px}
.empty{color:var(--muted)}
.alert{background:var(--bad-bg);color:var(--bad);padding:8px 12px;border-radius:6px;font-weight:600}
.badge{display:inline-block;padding:1px 8px;border-radius:999px;font-size:.82rem;font-weight:600;white-space:nowrap}
.badge.good{background:var(--good-bg);color:var(--good)}.badge.warn{background:var(--warn-bg);color:var(--warn)}
.badge.bad{background:var(--bad-bg);color:var(--bad)}.badge.none{background:var(--none-bg);color:var(--none)}
.scroll{overflow-x:auto;max-width:100%;margin:8px 0;position:relative}
.scroll:focus{outline:2px solid var(--accent);outline-offset:2px}
table{border-collapse:collapse;width:100%;font-size:.9rem}
caption{text-align:left;font-weight:600;padding:0 0 6px;color:var(--muted)}
th,td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
thead th{font-size:.8rem;text-transform:uppercase;letter-spacing:.03em;color:var(--muted);white-space:nowrap}
tbody th{font-weight:600;overflow-wrap:break-word}
table.grid td{white-space:nowrap;font-variant-numeric:tabular-nums}
td.ok{background:var(--good-bg);color:var(--good)}td.bad,td.worse{background:var(--bad-bg);color:var(--bad)}
td.blocker{background:var(--bad-bg);color:var(--bad);font-weight:700}td.better{color:var(--good)}td.na{color:var(--muted)}
td.sev-high{color:var(--high);font-weight:700}td.sev-medium{color:var(--medium);font-weight:600}td.sev-low{color:var(--low)}
.sr{position:absolute;left:0;top:0;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}
ol.timeline{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}
.ph{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border:1px solid var(--line);border-radius:8px}
.ph .dot{display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--none-bg);border:2px solid var(--none);margin-right:6px;vertical-align:-1px}
.ph .pn{font-size:.8rem;font-weight:700;color:var(--muted)}.ph .pt{font-weight:600;line-height:1.3}
.ph .ps{font-size:.8rem;color:var(--muted)}
.ph.done .dot{background:var(--good);border-color:var(--good)}.ph.done{background:var(--good-bg)}
.ph.in-progress .dot{background:var(--warn);border-color:var(--warn)}.ph.in-progress{background:var(--warn-bg);border-color:var(--warn)}
.rings{display:flex;flex-wrap:wrap;gap:12px}
.ring{margin:0;text-align:center;width:120px}
.ring svg{display:block;margin:0 auto}
.ring .track{fill:none;stroke:var(--line);stroke-width:6}
.ring .arc{fill:none;stroke:var(--none);stroke-width:6;stroke-linecap:round}
.ring.good .arc{stroke:var(--good)}.ring.ok .arc{stroke:var(--warn)}.ring.bad .arc{stroke:var(--bad)}
.ring text{fill:var(--text);font:700 16px system-ui,sans-serif}
.ring figcaption{font-size:.85rem}
.sws{display:inline-flex;flex-wrap:wrap;gap:3px;vertical-align:middle;margin-left:6px}
.sw{display:inline-block;width:16px;height:16px;border-radius:4px;border:1px solid var(--line)}
.delta{display:block;font-size:.78rem;color:var(--muted)}.delta.blocker,.delta.worse{color:var(--bad);font-weight:600}.delta.better{color:var(--good)}
.sevbar{display:flex;height:12px;border-radius:6px;overflow:hidden;margin:10px 0;background:var(--line)}
.seg.sev-high{background:var(--high)}.seg.sev-medium{background:var(--medium)}.seg.sev-low{background:var(--low)}.seg.sev-info{background:var(--info)}
.bar{height:10px;background:var(--line);border-radius:5px;overflow:hidden;margin:8px 0}
.bar span{display:block;height:100%;background:var(--good)}
ul.facts{padding-left:18px;margin:0 0 8px}
details{margin:12px 0}summary{cursor:pointer;font-weight:600}
footer{max-width:1100px;margin:0 auto;padding:8px 16px 32px;color:var(--muted);font-size:.85rem}
@media (max-width:520px){h1{font-size:1.25rem}section{padding:12px}.ring{width:46%}}
@media print{section{break-inside:avoid}}
"""


def build(project, root, now, before_label=None, after_label=None):
    lh_runs = load_lighthouse(root)
    lh_before, lh_after = pick_before(lh_runs, before_label), pick_after(lh_runs, after_label)
    parity = load_parity(root)
    comp_reports, comp_latest = load_compliance(root)
    seo_latest = load_seo(root)
    gi = git_info(root)

    lh_section, lh_blockers = sec_lighthouse(lh_runs, lh_before, lh_after)
    comp_section, comp_high = sec_compliance(project, comp_reports, comp_latest)
    ctx = {"lh_before": lh_before, "lh_after": lh_after, "lh_blockers": lh_blockers, "comp_latest": comp_latest,
           "comp_high": comp_high, "seo_latest": seo_latest}
    step, cmd = next_step(project, ctx)

    p = project or {}
    name = p.get("displayName") or p.get("code") or "This site"
    mode = p.get("mode") or ""
    meta = []
    if p.get("code"):
        meta.append("<span>code %s</span>" % code(p["code"]))
    if p.get("domain"):
        meta.append("<span>%s</span>" % esc(p["domain"]))
    if mode:
        meta.append("<span>mode: <strong>%s</strong></span>" % esc(MODES.get(mode, mode)))
    if gi:
        meta.append("<span>branch %s, last commit %s%s</span>" % (code(gi["branch"]), esc(gi["last"] or "?"),
                                                                 (", %d uncommitted" % gi["dirty"]) if gi["dirty"] else ""))
    if (p.get("wp2next") or {}).get("version"):
        meta.append("<span>built with wp2next %s</span>" % esc(p["wp2next"]["version"]))

    blockers = []
    if comp_high:
        blockers.append("%d high compliance finding(s)" % comp_high)
    if lh_blockers:
        blockers.append("Lighthouse: " + ", ".join(lh_blockers))
    if (seo_latest.get("parity") or {}).get("blockers"):
        blockers.append("SEO parity: %d blocker(s)" % seo_latest["parity"]["blockers"])
    blk = ('<p class="alert" role="alert">Blockers: %s</p>' % esc("; ".join(blockers))) if blockers else ""
    nproj = "" if project else '<p class="empty">No wp2next.json found. Showing whatever reports exist in this folder.</p>'

    toc = [("phases", "Phases"), ("parity", "Parity"), ("lighthouse", "Lighthouse"), ("seo", "SEO"), ("compliance", "Compliance"),
           ("brand", "Brand"), ("forms", "Forms"), ("tracking", "Tracking"), ("content", "Content"), ("optimize", "Optimize"),
           ("handoff", "Handoff"), ("report", "Report"), ("departures", "Departures"), ("quality", "Design reviews")]
    title = "%s migration status" % name
    body = [
        '<header class="top"><div class="in"><h1>%s</h1><p class="meta">%s</p>%s'
        '<div class="next"><p><strong>Next:</strong> %s</p><p>Command: %s</p></div>%s'
        '<nav class="toc" aria-label="Sections">%s</nav></div></header><main>' % (
            esc(title), "".join(meta), nproj, esc(step), code(cmd), blk,
            "".join('<a href="#%s">%s</a>' % (i, esc(t)) for i, t in toc)),
        sec_phases(project), sec_parity(project, parity), lh_section, sec_seo(project, seo_latest), comp_section,
        sec_brand(project, root), sec_forms(project), sec_tracking(project), sec_content(project, root),
        sec_optimize(project, root), sec_handoff(project), sec_report(project), sec_departures(project), sec_quality(root),
        "</main><footer>Generated %s by wp2next <code>status --dashboard</code>. This page is self-contained: no scripts, "
        "no outside requests. Contact details, IDs and secrets are left out on purpose.</footer>" % esc(now),
    ]
    head = ('<!doctype html><html lang="en"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            '<meta name="color-scheme" content="light dark">'
            '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:">'
            '<meta name="robots" content="noindex,nofollow">'
            '<meta name="description" content="%s">'
            "<title>%s</title><style>%s</style></head><body>") % (
        esc("Where the %s WordPress to Next.js migration stands: phases, parity, Lighthouse, SEO, compliance, brand, forms and handoff." % name),
        esc(title), re.sub(r"\n", "", CSS))
    return head + "".join(body) + "</body></html>\n"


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
    ap = argparse.ArgumentParser(description="Build .wp2next/status.html from wp2next.json and the reports in the repo.")
    ap.add_argument("--project", help="path to wp2next.json (default: nearest one walking up from --root or the current folder)")
    ap.add_argument("--root", help="repo root (default: the folder holding wp2next.json, else the current folder)")
    ap.add_argument("--out", help="output file (default: <root>/.wp2next/status.html)")
    ap.add_argument("--open", action="store_true", help="open the page in the default browser afterwards")
    ap.add_argument("--before-label", help="Lighthouse label to compare against (default: newest `wp`, else newest `wp-*`)")
    ap.add_argument("--after-label", help="Lighthouse label to show as Next (default: newest `next*` by date, skipping `next-pre-*`)")
    a = ap.parse_args(argv)

    start = a.root or os.getcwd()
    pfile = a.project or find_project_file(start)
    if a.project and not os.path.isfile(a.project):
        print("status-dashboard: %s not found" % a.project, file=sys.stderr)
        return 2
    project = load_json(pfile) if pfile else None
    if pfile and not isinstance(project, dict):
        print("status-dashboard: %s is not valid JSON; showing the page without it" % os.path.basename(pfile), file=sys.stderr)
        project = None
    root = Path(a.root or (os.path.dirname(os.path.abspath(pfile)) if pfile else start)).resolve()
    out = Path(a.out) if a.out else root / ".wp2next" / "status.html"
    now = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    page = build(project, root, now, a.before_label, a.after_label)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page, encoding="utf-8")
    try:
        shown = out.resolve().relative_to(root)
    except ValueError:
        shown = out
    print("status-dashboard: wrote %s (%.1f KB)%s" % (shown, len(page.encode("utf-8")) / 1024.0, "" if project else " - no wp2next.json found"))
    if a.open:
        try:   # fsutil.open_target also works from WSL (opens the Windows browser)
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
            from fsutil import open_target
            open_target(str(out.resolve()))
        except Exception:  # noqa: BLE001
            import webbrowser
            webbrowser.open(out.resolve().as_uri())
    return 0


if __name__ == "__main__":
    sys.exit(main())
