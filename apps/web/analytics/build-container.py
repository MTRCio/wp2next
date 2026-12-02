#!/usr/bin/env python3
"""
Write apps/web/analytics/gtm-container.json, the GTM import file for wp2next.mtrc.io.

  python3 apps/web/analytics/build-container.py          # from the repo root
  python3 apps/web/analytics/build-container.py --check  # exit 1 if the committed file is stale

Why not skills/wp2next/references/gtm-container.py directly: that generator is built for client
sites, whose events are generate_lead / contact_click / virtual_page_view. This site sends other
events (copy_install_command, github_click, start_step), so this script reuses the generator's own
building blocks (T, ce, dlv, Tags, INIT, BUILTIN_VARS) and its validate() import-format rules, and
only supplies the site's tags. Keep the event list in step with src/lib/consent.ts (AnalyticsEvent)
and analytics/README.md.

Deliberate differences from the generated client container, each documented in README.md:
- No virtual_page_view trigger: GA4 counts route changes itself (enhanced measurement, history
  events) and there is no other vendor that would need it.
- Every GA4 tag also requires analytics_storage ("Require additional consent"), on top of the
  built-in checks. The site loads GTM only after analytics is granted anyway (basic Consent Mode,
  built-in banner instead of a CMP); this keeps the event tags silent after a later Reject.
- No CMP template and no consent-default tag: the defaults come from site code (src/lib/consent.ts).
- The Google tag sets cookie_domain to wp2next.mtrc.io (the generator leaves it on "auto"): the site
  is a subdomain of mtrc.io, and "auto" would share the _ga identifier with MTRC's other sites.
"""
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
GEN = os.path.join(ROOT, "skills", "wp2next", "references", "gtm-container.py")
OUT = os.path.join(HERE, "gtm-container.json")

GTM_ID = "GTM-NFXLGCRL"
GA4_ID = "G-3VM8YNX50P"  # scrub-check: allow (the site's own public GA4 ID)
DOMAIN = "wp2next.mtrc.io"

# event name -> dataLayer params sent with it (see src/lib/consent.ts and ConsentManager.tsx)
# The measurement ID is public, but skills/wp2next/scripts/scrub-check.py flags any real-looking
# tag ID. Its per-line "scrub-check: allow" marker cannot sit in JSON as a comment, so each tag is
# written on one line and carries the marker in its notes (shown in GTM as the tag's note).
ALLOW_NOTE = "Public site ID, scrub-check: allow"

EVENTS = {
    "copy_install_command": ["copy_location"],
    "github_click": ["link_url", "link_location"],
    "start_step": ["step"],
}


def load_generator():
    spec = importlib.util.spec_from_file_location("gtm_container", GEN)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def build(g):
    need = g.consent_needed(["analytics_storage"])
    tags = g.Tags()
    # cookie_domain: without it GA4 uses "auto" and writes _ga on .mtrc.io, sharing one client ID with
    # MTRC's other sites. Pinned to this host, the identifier stays this site's own (as the privacy
    # policy says), and the site can delete it after a Reject (src/lib/consent.ts).
    config = {"type": "LIST", "key": "configSettingsTable", "list": [
        {"type": "MAP", "map": [g.T("parameter", "cookie_domain"), g.T("parameterValue", DOMAIN)]}]}
    t = tags.add("GA4 - Google Tag", "googtag", [g.T("tagId", GA4_ID), config], g.INIT,
                 notes="GA4 for wp2next.mtrc.io. Fires on Initialization - All Pages. The site loads GTM only "
                       "after analytics is granted (built-in banner, basic Consent Mode). cookie_domain is "
                       "pinned to wp2next.mtrc.io so _ga is not shared with other mtrc.io sites. " + ALLOW_NOTE)
    t["consentSettings"] = need
    triggers, params = [], []
    for i, (event, ps) in enumerate(EVENTS.items()):
        trig = str(10 + i)
        triggers.append(g.ce(trig, event))
        t = tags.add("GA4 Event - " + event, "gaawe",
                     [g.T("eventName", event), g.T("measurementIdOverride", GA4_ID), g.table(ps)], trig,
                     notes="Pushed by the site code (see apps/web/analytics/README.md). " + ALLOW_NOTE)
        t["consentSettings"] = need
        params += ps
    variables = [g.dlv(100 + i, n) for i, n in enumerate(dict.fromkeys(params))]
    return {"exportFormatVersion": 2, "exportTime": "2026-01-01 00:00:00", "containerVersion": {
        "path": "accounts/0/containers/0/versions/0", **g.Z, "containerVersionId": "0",
        "container": {**g.Z, "name": DOMAIN, "publicId": GTM_ID, "usageContext": ["WEB"]},
        "tag": tags.items,
        "trigger": triggers,
        "variable": variables,
        "builtInVariable": [{**g.Z, "type": t, "name": n} for t, n in g.BUILTIN_VARS]}}


def dump(out):
    """Indented JSON, except each tag on one line (so its notes' allow marker shares the ID's line)."""
    tags = out["containerVersion"]["tag"]
    shell = json.loads(json.dumps(out))
    shell["containerVersion"]["tag"] = ["@@TAG%d@@" % i for i in range(len(tags))]
    text = json.dumps(shell, indent=2)
    for i, t in enumerate(tags):
        text = text.replace('"@@TAG%d@@"' % i, json.dumps(t, ensure_ascii=False))
    return text + "\n"


def main():
    g = load_generator()
    out = build(g)
    probs = g.validate(out)
    if probs:
        sys.exit("build-container: the container breaks the GTM import rules:\n  " + "\n  ".join(probs))
    text = dump(out)
    if "--check" in sys.argv[1:]:
        try:
            with open(OUT, encoding="utf-8") as f:
                current = f.read()
        except FileNotFoundError:
            current = ""
        if current != text:
            sys.exit("build-container: %s is stale; run python3 apps/web/analytics/build-container.py" % OUT)
        print("build-container: %s is current" % os.path.relpath(OUT, ROOT))
        return
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    cv = out["containerVersion"]
    print("%s: %d tags, %d triggers, %d variables" % (os.path.relpath(OUT, ROOT), len(cv["tag"]), len(cv["trigger"]), len(cv["variable"])))


if __name__ == "__main__":
    main()
