#!/usr/bin/env python3
"""
Write docs/analytics/gtm-container.json (a GTM import file) and docs/analytics/README.md
(the setup checklist for the person who imports it). Python 3.9+, stdlib only.

  python3 gtm-container.py --config wp2next.json
  python3 gtm-container.py --gtm GTM-XXXXXXX --ga4 G-XXXXXXXXXX --domain example.com \
      [--analytics ga4,plausible] \
      [--ads AW-123456789 --ads-label AbCdEf123 [--ads-contact-label XyZ789]] \
      [--tags meta=123456789012345,linkedin=1234567,clarity=abcd1234,google-ads.remarketing=false] \
      [--consent us-only|consent-mode-v2] [--cmp cookieyes|termly|...] \
      [--lead-params form_subject,form_type,form_location] \
      [--out docs/analytics/gtm-container.json] [--readme docs/analytics/README.md | --no-readme]
  python3 gtm-container.py --list-tags

Command-line values override --config. Tag keys and fields: see references/tracking.md.
Only for sites with tracking.tagManager = "gtm" (the default when the key is missing). With
tagManager "none" the script refuses: analytics is loaded directly (references/analytics-providers.md).

What it generates:
- Google tags natively (built-in consent): GA4 Google tag (googtag) and GA4 events (gaawe), only when
  tracking.analytics includes "ga4"; Google Ads Google tag (googtag), Conversion Linker (gclidw),
  lead/contact conversions (awct), remarketing (sp), whenever tracking.tags.google-ads has an ID.
- Every other vendor as a Custom HTML (html) tag with the vendor's standard base code, the ID
  substituted, consentSettings NEEDED with the right consent types, and a note naming the
  Community Template Gallery template to switch to. Vendors whose base code does not follow
  client-side navigation also get a "- Page View" tag on the virtual_page_view event, which
  AnalyticsListener pushes on every Next.js route change after the first page.
- Never a consent-default tag: consent defaults come from site code or from the CMP's own GTM
  template (Consent Initialization trigger), never from Custom HTML.

Lenient inputs (warn, never fail): numeric IDs are turned into strings; a tag with no ID yet is
skipped and listed under "Still to fill in"; an unknown tag key is skipped and listed under
"Set up by hand". A badly formatted ID is still an error.

Import-format rules (GTM rejects the file otherwise, with "Service unavailable" or "invalid character"):
- accountId / containerId / containerVersionId are "0"; GTM assigns real ones on import.
- No fingerprints, no tagManagerUrl, no empty strings.
- Names: letters, digits, spaces, "-" and "_" only. No ":" (that broke "Link Click - tel:").
- Custom-event triggers only (plus the built-in All Pages / Initialization triggers). tel:/mailto:
  clicks and route changes are pushed from code (AnalyticsListener), not built with LINK_CLICK or
  HISTORY_CHANGE triggers.
- IDs are literal values in tag parameters, not constant variables.
The script validates its own output and exits non-zero if any rule is broken.
"""
import argparse
import json
import os
import re
import sys

# --------------------------------------------------------------------------------------------
# Constants
# --------------------------------------------------------------------------------------------
INIT, ALL = "2147479573", "2147479553"  # built-in "Initialization - All Pages", "All Pages"
TRIG_LEAD, TRIG_CONTACT, TRIG_PV = "10", "11", "12"
PV_EVENT = "virtual_page_view"  # pushed by AnalyticsListener on client-side route changes
NAME_RE = re.compile(r"[A-Za-z0-9 _\-]+")
SAFE_ID = re.compile(r"[A-Za-z0-9_\-]+")  # anything placed inside a JS string must match this
BUILTIN_VARS = [("EVENT", "Event"), ("PAGE_URL", "Page URL"), ("PAGE_PATH", "Page Path")]
CONSENT_MODES = {"us-only": "us-only", "consent-mode-v2": "consent-mode-v2", "cmp": "consent-mode-v2"}
ANALYTICS = ["ga4", "hubspot", "plausible", "fathom", "matomo", "posthog", "vercel-analytics", "none"]
GALLERY = "Tags > New > Tag Configuration > Discover more tag types in the Community Template Gallery"
APP = "apps/web/src"  # site code lives in the monorepo's web app

# Consent management platforms. template: the GTM Community Template Gallery name (None = no
# template; the CMP is loaded by a script tag in the layout). Facts from research/compliance-cmp.md,
# checked 2026-12; names marked unverified must not be presented as fact.
CMPS = {
    "termly": {"label": "Termly", "idName": "Website UUID",
               "template": '"Termly Consent Management Platform" (Termly\'s own docs call it "Termly Consent Mode")',
               "source": "https://support.termly.io/en/articles/7904733-how-to-use-termly-with-google-tag-manager"},
    "cookieyes": {"label": "CookieYes", "idName": "Website key",
                  "template": '"CookieYes CMP" by cookieyeshq',
                  "source": "https://www.cookieyes.com/documentation/implementing-google-consent-mode-using-cookieyes/"},
    "cookiebot": {"label": "Cookiebot", "idName": "Domain Group ID (CBID)",
                  "template": '"Cookiebot CMP" (gallery name not verified; search "Cookiebot")',
                  "source": "https://support.google.com/tagmanager/answer/10718549"},
    "usercentrics": {"label": "Usercentrics", "idName": "Settings ID",
                     "template": 'the Usercentrics template (exact gallery name not verified; search "Usercentrics")',
                     "source": "https://support.google.com/tagmanager/answer/10718549"},
    "osano": {"label": "Osano", "idName": "Account and config IDs",
              "template": '"Osano Consent Manager" by Osano',
              "source": "https://support.google.com/analytics/answer/14563171"},
    "iubenda": {"label": "iubenda", "idName": "siteId / cookiePolicyId",
                "template": '"iubenda Privacy Controls and Cookie Solution"',
                "source": "https://support.google.com/analytics/answer/14546074"},
    "onetrust": {"label": "OneTrust", "idName": "Data Domain Script ID", "template": None,
                 "note": "OneTrust uses its integration script with the Consent Mode toggle on, not a gallery template.",
                 "source": "https://support.google.com/tagmanager/answer/10718549"},
    "enzuzo": {"label": "Enzuzo", "idName": "Domain ID", "template": None,
               "note": "Enzuzo is not on Google's CMP integration page; install method not verified.",
               "source": "https://enzuzo.com/"},
    "other": {"label": "another CMP", "idName": "ID", "template": None, "source": "https://support.google.com/tagmanager/answer/10718549"},
}
WP_ONLY_CMPS = {"complianz", "complianz-gdpr", "complianz-gdpr-premium", "gdpr-cookie-compliance", "cookie-notice",
                "real-cookie-banner", "borlabs-cookie"}

# Analytics providers that are not GTM tags here: the site code loads them (Analytics.tsx) and
# lib/analytics.ts track() sends events to them. See references/analytics-providers.md.
DIRECT = {
    "plausible": {"label": "Plausible", "aliases": ["plausible-analytics"]},
    "fathom": {"label": "Fathom", "aliases": ["fathom-analytics", "usefathom"]},
    "matomo": {"label": "Matomo", "aliases": ["piwik"]},
    "posthog": {"label": "PostHog", "aliases": []},
    "vercel-analytics": {"label": "Vercel Web Analytics", "aliases": ["vercel"]},
}

# Vendor catalog. Keep in sync with references/tracking.md (that file is the human-readable copy).
# html: base code ({ID} substituted). lead/contact: event code fired on generate_lead / contact_click.
# pageview: code fired on virtual_page_view (client-side route change); None when the vendor follows
#   route changes itself (spa_note says why) or the call is unknown.
# verified: True only where the snippet was checked against the vendor's own docs.
VENDORS = {
    "meta": {
        "label": "Meta Pixel", "aliases": ["facebook", "fb", "meta-pixel"],
        "id_re": r"\d{6,20}", "id_hint": "numeric Pixel (dataset) ID",
        "consent": ["ad_storage", "ad_user_data", "ad_personalization"],
        "template": 'Meta\'s official "Facebook Pixel" template (search "Facebook Pixel"; the older community '
                    'version is published by facebookarchive)',
        "source": "https://developers.facebook.com/documentation/ads-commerce/gateway-products/signals-gateway/pixel-setup-google-tag-manager",
        "verified": False,
        # fbq.disablePushState stops the pixel's own history tracking so page views are not counted
        # twice; the Page View tag below sends them instead (unverified on an official page).
        "html": """<script>
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window,document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq.disablePushState = true;
fbq('init', '{ID}');
fbq('track', 'PageView');
</script>""",
        "pageview": "<script>if (window.fbq) fbq('track', 'PageView');</script>",
        "spa_note": "The base code sets `fbq.disablePushState = true` (stops the pixel's own history tracking; "
                    "not verified on an official page) and the Page View tag sends each route change.",
        "lead": "<script>if (window.fbq) fbq('track', 'Lead');</script>",
        "contact": "<script>if (window.fbq) fbq('track', 'Contact');</script>",
    },
    "linkedin": {
        "label": "LinkedIn Insight Tag", "aliases": ["linkedin-insight", "li"],
        "id_re": r"\d{3,12}", "id_hint": "numeric Partner ID",
        "consent": ["ad_storage"],
        "template": '"LinkedIn InsightTag 2.0" by linkedin',
        "source": "https://www.linkedin.com/help/lms/answer/65628",
        "verified": False,
        "fields": {"leadConversionId": r"\d{3,15}"},
        "html": """<script type="text/javascript">
_linkedin_partner_id = "{ID}";
window._linkedin_data_partner_ids = window._linkedin_data_partner_ids || [];
window._linkedin_data_partner_ids.push(_linkedin_partner_id);
</script><script type="text/javascript">
(function(l) {
if (!l){window.lintrk = function(a,b){window.lintrk.q.push([a,b])};
window.lintrk.q=[]}
var s = document.getElementsByTagName("script")[0];
var b = document.createElement("script");
b.type = "text/javascript";b.async = true;
b.src = "https://snap.licdn.com/li.lms-analytics/insight.min.js";
s.parentNode.insertBefore(b, s);})(window.lintrk);
</script>""",
        "pageview": None,
        "spa_note": "No documented page-view call for route changes was found (unverified). Retargeting by URL "
                    "may only see the landing page; check LinkedIn's Insight Tag status after clicking through.",
        # Only emitted when tags.linkedin.leadConversionId is set (LinkedIn conversions need an ID).
        "lead": "<script>if (window.lintrk) window.lintrk('track', { conversion_id: {leadConversionId} });</script>",
        "lead_needs": "leadConversionId",
    },
    "microsoft-ads": {
        "label": "Microsoft Advertising UET", "aliases": ["uet", "bing", "bing-ads", "microsoft"],
        "id_re": r"\d{4,12}", "id_hint": "numeric UET tag ID",
        "consent": ["ad_storage"],
        "template": 'a "Microsoft Advertising Universal Event Tracking" template from Microsoft, if the gallery has '
                    'one (not confirmed; otherwise keep this Custom HTML tag, checked 2026-12)',
        "source": "https://about.ads.microsoft.com/en/blog/post/march-2025/providing-user-consent-signals-on-your-microsoft-campaigns-by-may-5-2025",
        "verified": False,
        "html": """<script>
(function(w,d,t,r,u){var f,n,i;w[u]=w[u]||[],f=function(){var o={ti:"{ID}", enableAutoSpaTracking: true};
o.q=w[u],w[u]=new UET(o),w[u].push("pageLoad")},n=d.createElement(t),n.src=r,n.async=1,
n.onload=n.onreadystatechange=function(){var s=this.readyState;s&&s!=="loaded"&&s!=="complete"||
(f(),n.onload=n.onreadystatechange=null)},i=d.getElementsByTagName(t)[0],i.parentNode.insertBefore(n,i)})
(window,document,"script","//bat.bing.com/bat.js","uetq");
</script>""",
        "pageview": None,
        "spa_note": "The base code sets `enableAutoSpaTracking: true`, so UET records route changes itself.",
        "lead": "<script>window.uetq = window.uetq || []; window.uetq.push('event', 'submit_lead_form', {});</script>",
        "contact": "<script>window.uetq = window.uetq || []; window.uetq.push('event', 'contact', {});</script>",
    },
    "clarity": {
        "label": "Microsoft Clarity", "aliases": ["ms-clarity"],
        "id_re": r"[a-z0-9]{6,16}", "id_hint": "Project ID from clarity.microsoft.com/projects/view/<id>/",
        "consent": ["analytics_storage"],
        "template": '"Microsoft Clarity - Official" (or Clarity > Settings > Setup > Google Tag Manager)',
        "source": "https://learn.microsoft.com/en-us/clarity/third-party-integrations/google-tag-manager",
        "verified": False,
        "html": """<script type="text/javascript">
(function(c,l,a,r,i,t,y){
c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
})(window, document, "clarity", "script", "{ID}");
</script>""",
        "pageview": None,
        "spa_note": "Clarity records the whole session, including route changes (check a recording after launch).",
    },
    "hotjar": {
        "label": "Hotjar", "aliases": [],
        "id_re": r"\d{4,12}", "id_hint": "numeric Site ID",
        "consent": ["analytics_storage"],
        "template": 'the built-in "Hotjar Tracking Code" tag type (or Hotjar\'s own GTM integration)',
        "source": "https://help.hotjar.com/hc/en-us/articles/36820058585873-Install-the-Tracking-Code-with-Google-Tag-Manager",
        "verified": False,
        "html": """<script>
(function(h,o,t,j,a,r){
h.hj=h.hj||function(){(h.hj.q=h.hj.q||[]).push(arguments)};
h._hjSettings={hjid:{ID},hjsv:6};
a=o.getElementsByTagName('head')[0];
r=o.createElement('script');r.async=1;
r.src=t+h._hjSettings.hjid+j+h._hjSettings.hjsv;
a.appendChild(r);
})(window,document,'https://static.hotjar.com/c/hotjar-','.js?sv=');
</script>""",
        "pageview": None,
        "spa_note": "Hotjar is said to follow URL changes itself (not verified); check a recording after launch.",
    },
    "tiktok": {
        "label": "TikTok Pixel", "aliases": ["tiktok-pixel"],
        "id_re": r"[A-Z0-9]{10,30}", "id_hint": "alphanumeric Pixel ID (format not verified)",
        "consent": ["ad_storage", "ad_user_data", "ad_personalization"],
        "template": 'TikTok Events Manager > Data sources > your pixel > Settings > Partner Platform > Google Tag '
                    'Manager (recommended by TikTok), or the gallery "TikTok Pixel" template (owner not verified)',
        "source": "https://ads.tiktok.com/help/article/get-started-google-tag-manager",
        "verified": False,
        "html": """<script>
!function (w, d, t) {
  w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=document.createElement("script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};
  ttq.load('{ID}');
  ttq.page();
}(window, document, 'ttq');
</script>""",
        "pageview": "<script>if (window.ttq) ttq.page();</script>",
        "lead": "<script>if (window.ttq) ttq.track('SubmitForm');</script>",
        "contact": "<script>if (window.ttq) ttq.track('Contact');</script>",
    },
    "pinterest": {
        "label": "Pinterest Tag", "aliases": ["pinterest-tag"],
        "id_re": r"\d{8,20}", "id_hint": "numeric Tag ID from Ads > Conversions",
        "consent": ["ad_storage", "ad_user_data", "ad_personalization"],
        "template": '"Pinterest Tag" (search "Pinterest" in Tag Configuration)',
        "source": "https://help.pinterest.com/en/node/1261",
        "verified": False,
        "html": """<script>
!function(e){if(!window.pintrk){window.pintrk=function(){
window.pintrk.queue.push(Array.prototype.slice.call(arguments))};var
n=window.pintrk;n.queue=[],n.version="3.0";var
t=document.createElement("script");t.async=!0,t.src=e;var
r=document.getElementsByTagName("script")[0];
r.parentNode.insertBefore(t,r)}}("https://s.pinimg.com/ct/core.js");
pintrk('load', '{ID}');
pintrk('page');
</script>""",
        "pageview": "<script>if (window.pintrk) pintrk('page');</script>",
        "lead": "<script>if (window.pintrk) pintrk('track', 'lead');</script>",
    },
    "reddit": {
        "label": "Reddit Pixel", "aliases": ["reddit-pixel"],
        "id_re": r"[A-Za-z0-9_]{4,40}", "id_hint": "Pixel ID from Reddit Events Manager (format not verified)",
        "consent": ["ad_storage", "ad_user_data", "ad_personalization"],
        "template": '"Reddit Pixel" (official, github.com/reddit/reddit-gtm-template). Do not also use Reddit\'s '
                    'Events Manager GTM flow, or events double',
        "source": "https://github.com/reddit/reddit-gtm-template",
        "verified": False,
        "html": """<script>
!function(w,d){if(!w.rdt){var p=w.rdt=function(){p.sendEvent?p.sendEvent.apply(p,arguments):p.callQueue.push(arguments)};
p.callQueue=[];var t=d.createElement("script");t.src="https://www.redditstatic.com/ads/pixel.js",t.async=!0;
var s=d.getElementsByTagName("script")[0];s.parentNode.insertBefore(t,s)}}(window,document);
rdt('init', '{ID}');
rdt('track', 'PageVisit');
</script>""",
        "pageview": "<script>if (window.rdt) rdt('track', 'PageVisit');</script>",
        "lead": "<script>if (window.rdt) rdt('track', 'Lead');</script>",
    },
    "x": {
        "label": "X Pixel", "aliases": ["twitter", "x-pixel", "twitter-pixel"],
        "id_re": r"[a-z0-9]{4,12}", "id_hint": "Pixel ID from X Ads Manager > Tools > Events Manager (format not verified)",
        "consent": ["ad_storage", "ad_user_data", "ad_personalization"],
        "template": '"Twitter Base Pixel" plus one "Twitter Event Pixel" per conversion (owner not verified)',
        "source": "https://docs.getelevar.com/docs/how-to-implement-twitter-pixelweb-tracking-via-google-tag-manager",
        "verified": False,
        "fields": {"leadEventId": r"tw-[a-z0-9]+-[a-z0-9]+"},
        "html": """<script>
!function(e,t,n,s,u,a){e.twq||(s=e.twq=function(){s.exe?s.exe.apply(s,arguments):s.queue.push(arguments);
},s.version='1.1',s.queue=[],u=t.createElement(n),u.async=!0,u.src='https://static.ads-twitter.com/uwt.js',
a=t.getElementsByTagName(n)[0],a.parentNode.insertBefore(u,a))}(window,document,'script');
twq('config', '{ID}');
</script>""",
        "pageview": None,
        "spa_note": "No documented page-view call for route changes was found (unverified); URL-based audiences "
                    "may only see the landing page.",
        # X conversions need a per-event ID (tw-<pixel>-<event>); only emitted when leadEventId is set.
        "lead": "<script>if (window.twq) twq('event', '{leadEventId}', {});</script>",
        "lead_needs": "leadEventId",
    },
    "snap": {
        "label": "Snap Pixel", "aliases": ["snapchat"],
        "id_re": r"[a-f0-9\-]{8,40}", "id_hint": "Pixel ID from Snap Ads Manager > Events Manager (UUID-like, not verified)",
        "consent": ["ad_storage", "ad_user_data", "ad_personalization"],
        "template": '"Snap Pixel" (publisher not verified)',
        "source": "https://businesshelp.snapchat.com/",
        "verified": False,
        "html": """<script type="text/javascript">
(function(e,t,n){if(e.snaptr)return;var a=e.snaptr=function()
{a.handleRequest?a.handleRequest.apply(a,arguments):a.queue.push(arguments)};
a.queue=[];var s='script';r=t.createElement(s);r.async=!0;
r.src=n;var u=t.getElementsByTagName(s)[0];
u.parentNode.insertBefore(r,u);})(window,document,
'https://sc-static.net/scevent.min.js');
snaptr('init', '{ID}', {});
snaptr('track', 'PAGE_VIEW');
</script>""",
        "pageview": "<script>if (window.snaptr) snaptr('track', 'PAGE_VIEW');</script>",
        "lead": "<script>if (window.snaptr) snaptr('track', 'SIGN_UP');</script>",
    },
    "callrail": {
        "label": "CallRail", "aliases": ["call-rail", "dni"],
        "id_re": r"(https:)?//cdn\.callrail\.com/companies/[0-9]+/[A-Za-z0-9]+/[0-9]+/swap\.js",
        "id_hint": "the full swap.js URL from CallRail > Integrations > Google Tag Manager",
        "consent": ["analytics_storage"],
        "template": None,
        "source": "https://support.callrail.com/hc/en-us/articles/5712136719757",
        "verified": False,
        "html": """<script type="text/javascript" src="{ID}"></script>""",
        "pageview": None,
        "spa_note": "CallRail's behavior on route changes is not verified: click a menu link, then check the "
                    "number still swaps.",
    },
    "hubspot": {
        "label": "HubSpot tracking code", "aliases": ["hs"],
        "id_re": r"\d{3,12}", "id_hint": "numeric Hub ID",
        "consent": ["analytics_storage"],
        "template": None,
        "source": "https://knowledge.hubspot.com/reports/install-the-hubspot-tracking-code",
        "verified": True,
        "html": """<script type="text/javascript" id="hs-script-loader" async defer src="//js.hs-scripts.com/{ID}.js"></script>""",
        # setPath + trackPageView is HubSpot's documented single-page-app pattern.
        "pageview": "<script>var _hsq = window._hsq = window._hsq || []; "
                    "_hsq.push(['setPath', window.location.pathname + window.location.search]); "
                    "_hsq.push(['trackPageView']);</script>",
    },
}
GOOGLE_ADS_KEYS = {"google-ads", "ads", "adwords", "googleads"}
ALIAS = {}
for _k, _v in list(VENDORS.items()) + list(DIRECT.items()):
    ALIAS[_k] = _k
    for _a in _v["aliases"]:
        ALIAS[_a] = _k
for _a in GOOGLE_ADS_KEYS:
    ALIAS[_a] = "google-ads"

WARNINGS = []


def die(msg):
    sys.stderr.write("gtm-container.py: error: %s\n" % msg)
    sys.exit(2)


def warn(msg):
    WARNINGS.append(msg)
    sys.stderr.write("gtm-container.py: warning: %s\n" % msg)


# --------------------------------------------------------------------------------------------
# Inputs
# --------------------------------------------------------------------------------------------
def parse_bool(v):
    if isinstance(v, bool):
        return v
    return str(v).strip().lower() in ("1", "true", "yes", "on")


def as_str(x):
    """IDs may arrive as JSON numbers (config.py set parses JSON). Make them strings; keep booleans."""
    if isinstance(x, bool) or x is None:
        return x
    if isinstance(x, int):
        return str(x)
    if isinstance(x, float):
        return str(int(x)) if x.is_integer() else str(x)
    if isinstance(x, str):
        return x.strip()
    return x


def blank(x):
    return x is None or (isinstance(x, str) and not x.strip())


def parse_tags_flag(s):
    """'meta=123,google-ads.remarketing=false' -> {'meta': {'id': '123'}, 'google-ads': {'remarketing': 'false'}}"""
    out = {}
    for part in [p.strip() for p in (s or "").split(",") if p.strip()]:
        if "=" not in part:
            die("--tags entry %r must be key=ID or key.field=value" % part)
        k, v = part.split("=", 1)
        k, v = k.strip(), v.strip()
        field = "id"
        if "." in k:
            k, field = k.split(".", 1)
        out.setdefault(k.lower(), {})[field] = v
    return out


def normalize_tags(raw, unknown):
    """Map aliases to keys, coerce values to strings, drop disabled tags. Unknown keys go to `unknown`."""
    tags = {}
    if raw is not None and not isinstance(raw, dict):
        warn("tracking.tags must be an object; ignored")
        return tags
    for k, v in (raw or {}).items():
        key = ALIAS.get(str(k).strip().lower())
        if not key:
            if str(k) not in unknown:
                unknown.append(str(k))
            warn("unknown tag %r: skipped; set it up by hand in GTM (listed in the README). Known keys: --list-tags" % k)
            continue
        if isinstance(v, (str, int, float)) and not isinstance(v, bool):
            v = {"id": v}
        if v is None:
            v = {}
        if not isinstance(v, dict):
            warn("tag %r must be an ID or an object like {\"id\": \"...\"}; skipped" % k)
            continue
        v = {f: as_str(x) for f, x in v.items()}
        if v.get("enabled") is False or str(v.get("enabled", "")).lower() == "false":
            continue
        v.pop("enabled", None)
        tags.setdefault(key, {}).update({f: x for f, x in v.items() if not blank(x)})
    return tags


def parse_analytics(v):
    if v is None:
        return None
    items = v if isinstance(v, list) else re.split(r"[,\s]+", str(v))
    out = []
    for x in items:
        x = str(x).strip().lower()
        if not x:
            continue
        if x == "vercel":
            x = "vercel-analytics"
        if x not in ANALYTICS:
            warn("tracking.analytics value %r is not one of %s; ignored" % (x, "|".join(ANALYTICS)))
            continue
        if x != "none" and x not in out:
            out.append(x)
    return out


def parse_cmp(v):
    """tracking.cmp: {provider, id, googleCertified, detectedFromWp} or a legacy plain name."""
    if blank(v):
        return {"provider": "none"}
    if isinstance(v, str):
        p = v.strip().lower()
        return {"provider": p} if p in CMPS or p == "none" else {"provider": "other", "name": v.strip()}
    if not isinstance(v, dict):
        warn("tracking.cmp must be an object; ignored")
        return {"provider": "none"}
    c = {k: as_str(x) for k, x in v.items()}
    p = str(c.get("provider") or "none").strip().lower()
    if p not in CMPS and p != "none":
        c["name"] = c.get("name") or c.get("provider")
        p = "other"
    c["provider"] = p
    return {k: x for k, x in c.items() if not blank(x)}


def load_inputs(a):
    cfg = {}
    if a.config:
        try:
            with open(a.config, encoding="utf-8") as f:
                cfg = json.load(f)
        except (OSError, ValueError) as e:
            die("cannot read %s: %s" % (a.config, e))
    tr = cfg.get("tracking") or {}

    tm = str(tr.get("tagManager") or "gtm").strip().lower()
    if tm != "gtm":
        die("tracking.tagManager is %r, so this site has no GTM container to build. Analytics loads directly "
            "from the site code (see references/analytics-providers.md). To use GTM, set tracking.tagManager "
            "to \"gtm\" (config.py set tracking.tagManager gtm --project) and run this again." % tm)

    consent = tr.get("consent")
    cmp_raw = tr.get("cmp")
    if isinstance(consent, dict):  # legacy {mode, cmp}
        cmp_raw = consent.get("cmp", cmp_raw)
        consent = consent.get("mode")

    ga4 = as_str(a.ga4 or tr.get("ga4"))
    analytics = parse_analytics(a.analytics) if a.analytics else parse_analytics(tr.get("analytics"))
    if analytics is None:  # key missing: v1 projects always had GA4
        analytics = ["ga4"]
    if a.ga4 and "ga4" not in analytics:
        analytics.insert(0, "ga4")

    sc = tr.get("searchConsole")
    sc = sc if isinstance(sc, dict) else {}
    inp = {
        "gtm": as_str(a.gtm or tr.get("gtm")),
        "ga4": ga4 if "ga4" in analytics else None,
        "analytics": analytics,
        "domain": a.domain or cfg.get("domain"),
        "displayName": cfg.get("displayName") or a.domain or cfg.get("domain"),
        "gscProperty": tr.get("gscProperty"),
        "gsc": parse_bool(sc.get("google", True)),
        "bing": parse_bool(sc.get("bing", True)),
        "consent": a.consent or consent or "us-only",
        "cmp": parse_cmp(a.cmp if a.cmp else cmp_raw),
        "leadParams": a.lead_params or ",".join(tr.get("leadParams") or []) or "form_type,form_location",
        "unknown": [],
        "pending": [],
    }
    if ga4 and "ga4" not in analytics:
        warn("tracking.ga4 is set but tracking.analytics does not include ga4: no GA4 tags generated")
    tags = normalize_tags(tr.get("tags"), inp["unknown"])
    for k, v in normalize_tags(parse_tags_flag(a.tags), inp["unknown"]).items():
        tags.setdefault(k, {}).update(v)
    if a.ads:
        tags.setdefault("google-ads", {})["id"] = a.ads.strip()
    if a.ads_label:
        tags.setdefault("google-ads", {})["leadLabel"] = a.ads_label.strip()
    if a.ads_contact_label:
        tags.setdefault("google-ads", {})["contactLabel"] = a.ads_contact_label.strip()
    inp["tags"] = tags
    return inp


def validate_inputs(inp):
    pend = inp["pending"]
    gtm = inp["gtm"]
    if blank(gtm):
        die("missing GTM container ID (--gtm or tracking.gtm in --config). Create the Web container in "
            "tagmanager.google.com first; the ID looks like GTM-XXXXXXX.")
    if not re.fullmatch(r"GTM-[A-Z0-9]{4,12}", gtm):
        die("GTM ID %r does not look like GTM-XXXXXXX" % gtm)
    if "ga4" in inp["analytics"]:
        if blank(inp["ga4"]):
            inp["ga4"] = None
            pend.append(("GA4 measurement ID", "tracking.ga4", "GA4 > Admin > Data streams > web stream > Measurement ID (G-...)"))
            warn("GA4 is the chosen analytics but tracking.ga4 is empty: GA4 tags skipped until it is set")
        elif not re.fullmatch(r"G-[A-Z0-9]{4,14}", inp["ga4"]):
            die("GA4 ID %r does not look like G-XXXXXXXXXX" % inp["ga4"])
    if not inp["domain"]:
        die("missing --domain (or domain in --config)")
    if inp["consent"] not in CONSENT_MODES:
        die("--consent must be us-only or consent-mode-v2 (got %r)" % inp["consent"])
    inp["consent"] = CONSENT_MODES[inp["consent"]]
    inp["lead"] = [p.strip() for p in inp["leadParams"].split(",") if p.strip()]
    for p in inp["lead"]:
        if not re.fullmatch(r"[a-z][a-z0-9_]{0,39}", p):
            die("lead param %r: use lower_snake_case (GA4 parameter names)" % p)

    # HubSpot chosen as analytics: its tracking code is a container tag.
    if "hubspot" in inp["analytics"] and "hubspot" not in inp["tags"]:
        inp["tags"]["hubspot"] = {}

    ads = inp["tags"].get("google-ads")
    if ads is not None:
        if blank(ads.get("id")):
            del inp["tags"]["google-ads"]
            pend.append(("Google Ads", "tracking.tags.google-ads.id", "Google Ads > Goals > Conversions > the website action > Tag setup (AW-...)"))
            warn("google-ads has no id yet: Google Ads tags skipped")
        else:
            if not re.fullmatch(r"AW-\d{6,14}", ads["id"]):
                die("Google Ads ID %r must look like AW-123456789" % ads["id"])
            for f in ("leadLabel", "contactLabel"):
                if ads.get(f) and not re.fullmatch(r"[A-Za-z0-9_\-]{4,40}", ads[f]):
                    die("google-ads.%s %r is not a conversion label" % (f, ads[f]))
            ads["remarketing"] = parse_bool(ads.get("remarketing", True))

    for key in list(inp["tags"]):
        if key == "google-ads" or key in DIRECT:
            continue
        v, t = VENDORS[key], inp["tags"][key]
        tid = t.get("id")
        if blank(tid):
            del inp["tags"][key]
            pend.append((v["label"], "tracking.tags.%s.id" % key, v["id_hint"]))
            warn("tag %s has no id yet (%s): skipped" % (key, v["id_hint"]))
            continue
        if not isinstance(tid, str):
            die("%s ID must be text, got %r" % (v["label"], tid))
        if not re.fullmatch(v["id_re"], tid):
            die("%s ID %r is not valid; expected: %s" % (v["label"], tid, v["id_hint"]))
        if key != "callrail" and not SAFE_ID.fullmatch(tid):
            die("%s ID %r contains unsafe characters" % (v["label"], tid))
        for f, pat in v.get("fields", {}).items():
            if t.get(f) and not re.fullmatch(pat, str(t[f])):
                die("%s.%s %r has an unexpected format" % (key, f, t[f]))

    # Direct providers: listed for the README, never in the container.
    inp["direct"] = [k for k in DIRECT if k in inp["analytics"] or k in inp["tags"]]
    for k in inp["direct"]:
        inp["tags"].pop(k, None)

    c = inp["cmp"]
    info = CMPS.get(c["provider"])
    # The CMP runs as its GTM template only when nothing in the site code needs to read consent. With
    # direct providers (Plausible, PostHog, ...) the CMP loads by script tag so lib/analytics.ts can see
    # its gtag('consent','update') calls.
    c["viaGtm"] = bool(info and info["template"]) and not inp["direct"]
    wp = str(c.get("detectedFromWp") or "").lower()
    c["wpOnly"] = bool(wp) and any(w in wp for w in WP_ONLY_CMPS)
    if inp["consent"] == "consent-mode-v2" and c["provider"] == "none":
        warn("consent-mode-v2 with no CMP chosen: pick one before launch (never invent one)")


# --------------------------------------------------------------------------------------------
# Container
# --------------------------------------------------------------------------------------------
Z = {"accountId": "0", "containerId": "0"}


def T(k, v):
    return {"type": "TEMPLATE", "key": k, "value": v}


def B(k, v):
    return {"type": "BOOLEAN", "key": k, "value": v}


def consent_needed(types):
    return {"consentStatus": "NEEDED", "consentType": {"type": "LIST", "list": [
        {"type": "TEMPLATE", "value": t} for t in types]}}


def table(params):
    return {"type": "LIST", "key": "eventSettingsTable", "list": [
        {"type": "MAP", "map": [T("parameter", p), T("parameterValue", "{{DLV - %s}}" % p)]} for p in params]}


def ce(i, ev):
    return {**Z, "triggerId": i, "name": "CE - " + ev, "type": "CUSTOM_EVENT",
            "customEventFilter": [{"type": "EQUALS", "parameter": [T("arg0", "{{_event}}"), T("arg1", ev)]}]}


def dlv(i, n):
    return {**Z, "variableId": str(i), "name": "DLV - " + n, "type": "v", "parameter": [
        {"type": "INTEGER", "key": "dataLayerVersion", "value": "2"}, B("setDefaultValue", "false"), T("name", n)]}


class Tags:
    def __init__(self):
        self.items, self.n = [], 0

    def add(self, name, typ, params, trig, notes=None, consent=None, once="ONCE_PER_EVENT"):
        self.n += 1
        t = {**Z, "tagId": str(self.n), "name": name, "type": typ, "parameter": params,
             "firingTriggerId": [trig], "tagFiringOption": once}
        t["consentSettings"] = consent_needed(consent) if consent else {"consentStatus": "NOT_SET"}
        if notes:
            t["notes"] = notes
        self.items.append(t)
        return t


def html_params(code):
    return [T("html", code), B("supportDocumentWrite", "false")]


def vendor_notes(key, v, kind):
    parts = ["Generated by wp2next as a Custom HTML stand-in (%s)." % kind]
    if v["template"]:
        parts.append("Recommended: replace with the Community Template Gallery template %s, same ID, same trigger, "
                     "same consent checks, then delete this tag." % v["template"])
    else:
        parts.append("No official gallery template; Custom HTML is the vendor's documented GTM method.")
    if not v["verified"]:
        parts.append("TODO: compare this snippet with the vendor's current base code before publishing (%s)." % v["source"])
    return " ".join(parts)


def build(inp):
    tags = Tags()
    ga4 = inp["ga4"]
    lead, click = inp["lead"], ["method", "contact_value", "link_location"]
    ads = inp["tags"].get("google-ads")

    if ga4:
        tags.add("GA4 - Google Tag", "googtag", [T("tagId", ga4)], INIT)
    if ads:
        tags.add("Google Ads - Google Tag", "googtag", [T("tagId", ads["id"])], INIT)
        tags.add("Google Ads - Conversion Linker", "gclidw",
                 [B("enableCrossDomain", "false"), B("enableUrlPassthrough", "false"), B("enableCookieOverrides", "false")], ALL)
    if ga4:
        tags.add("GA4 Event - generate_lead", "gaawe",
                 [T("eventName", "generate_lead"), T("measurementIdOverride", ga4), table(lead)], TRIG_LEAD)
        tags.add("GA4 Event - contact_click", "gaawe",
                 [T("eventName", "contact_click"), T("measurementIdOverride", ga4), table(click)], TRIG_CONTACT)
    if ads:
        cid = ads["id"][3:]  # drop "AW-"
        for field, name, trig in (("leadLabel", "Google Ads Conversion - Lead", TRIG_LEAD),
                                  ("contactLabel", "Google Ads Conversion - Contact Click", TRIG_CONTACT)):
            if ads.get(field):
                tags.add(name, "awct", [
                    B("enableConversionLinker", "true"), T("conversionCookiePrefix", "_gcl"),
                    T("conversionId", cid), T("conversionLabel", ads[field]), B("rdp", "false")], trig)
        if ads["remarketing"]:
            tags.add("Google Ads - Remarketing", "sp", [
                T("conversionId", cid), T("customParamsFormat", "NONE"), B("rdp", "false")], ALL,
                notes="Google Ads Remarketing (type sp, per Google's Tag Dictionary). The Google Ads Google tag already "
                      "builds remarketing lists; keep this only if you want an explicit remarketing tag. If the import "
                      "rejects it, delete it and set tracking.tags.google-ads.remarketing to false.")

    for key in [k for k in VENDORS if k in inp["tags"]]:
        v, t = VENDORS[key], inp["tags"][key]
        base = v["html"].replace("{ID}", t["id"])
        tags.add("%s - Base" % v["label"], "html", html_params(base), ALL,
                 notes=vendor_notes(key, v, "base code, All Pages"), consent=v["consent"], once="ONCE_PER_LOAD")
        if v.get("pageview"):
            tags.add("%s - Page View" % v["label"], "html", html_params(v["pageview"]), TRIG_PV,
                     notes=vendor_notes(key, v, "page view on " + PV_EVENT + ", i.e. client-side route changes"),
                     consent=v["consent"])
        for ev, trig, kind in (("lead", TRIG_LEAD, "generate_lead"), ("contact", TRIG_CONTACT, "contact_click")):
            code = v.get(ev)
            if not code:
                continue
            need = v.get("lead_needs") if ev == "lead" else None
            if need:
                if not t.get(need):
                    continue
                code = code.replace("{%s}" % need, str(t[need]))
            tags.add("%s - %s" % (v["label"], "Lead" if ev == "lead" else "Contact"), "html", html_params(code), trig,
                     notes=vendor_notes(key, v, "event on " + kind), consent=v["consent"])

    variables = [dlv(100 + i, n) for i, n in enumerate(dict.fromkeys(lead + click))]
    return {"exportFormatVersion": 2, "exportTime": "2026-01-01 00:00:00", "containerVersion": {
        "path": "accounts/0/containers/0/versions/0", **Z, "containerVersionId": "0",
        "container": {**Z, "name": inp["domain"], "publicId": inp["gtm"], "usageContext": ["WEB"]},
        "tag": tags.items,
        "trigger": [ce(TRIG_LEAD, "generate_lead"), ce(TRIG_CONTACT, "contact_click"), ce(TRIG_PV, PV_EVENT)],
        "variable": variables,
        "builtInVariable": [{**Z, "type": t, "name": n} for t, n in BUILTIN_VARS]}}


CONSENT_DEFAULT_RE = re.compile(r"""consent['"]\s*,\s*['"]default""")


def validate(out):
    """Return a list of problems; empty means the file follows the import-format rules."""
    probs = []
    cv = out["containerVersion"]
    for k, idk in (("tag", "tagId"), ("trigger", "triggerId"), ("variable", "variableId")):
        ids = [o[idk] for o in cv[k]]
        if len(ids) != len(set(ids)):
            probs.append("duplicate %s" % idk)
        names = [o["name"] for o in cv[k]]
        if len(names) != len(set(names)):
            probs.append("duplicate %s names" % k)
        probs += ["bad %s name %r" % (k, n) for n in names if not NAME_RE.fullmatch(n)]
    known = {v["name"] for v in cv["variable"]} | {n for _, n in BUILTIN_VARS} | {"_event"}
    probs += ["undefined variable {{%s}}" % m for m in set(re.findall(r"\{\{([^}]+)\}\}", json.dumps(out))) - known]
    trig_ids = {t["triggerId"] for t in cv["trigger"]} | {INIT, ALL}
    for t in cv["tag"]:
        probs += ["tag %r fires on unknown trigger %s" % (t["name"], x) for x in t["firingTriggerId"] if x not in trig_ids]
        if t["type"] == "html":
            cs = t.get("consentSettings", {})
            if cs.get("consentStatus") != "NEEDED" or not cs.get("consentType", {}).get("list"):
                probs.append("html tag %r lacks consentSettings NEEDED" % t["name"])
            if CONSENT_DEFAULT_RE.search(json.dumps(t["parameter"]).replace('\\"', '"')):
                probs.append("html tag %r sets consent defaults (must come from code or the CMP template)" % t["name"])
        for p in t["parameter"]:
            if p.get("key") in ("tagId", "conversionId", "measurementIdOverride", "html") and not isinstance(p.get("value"), str):
                probs.append("tag %r parameter %s is not a string" % (t["name"], p.get("key")))
    probs += ["trigger %r is not CUSTOM_EVENT" % t["name"] for t in cv["trigger"] if t["type"] != "CUSTOM_EVENT"]
    if (cv["accountId"], cv["containerId"], cv["containerVersionId"]) != ("0", "0", "0"):
        probs.append("account/container/version IDs must be \"0\"")

    def walk(o, path="$"):
        if isinstance(o, dict):
            for k, v in o.items():
                if k in ("fingerprint", "tagManagerUrl"):
                    probs.append("forbidden key %s at %s" % (k, path))
                walk(v, path + "." + k)
        elif isinstance(o, list):
            for i, v in enumerate(o):
                walk(v, "%s[%d]" % (path, i))
        elif o == "" or o is None:
            probs.append("empty value at %s" % path)
        elif isinstance(o, (int, float)) and not isinstance(o, bool) and path.split(".")[-1] != "exportFormatVersion":
            probs.append("number (not string) at %s" % path)
    walk(out)
    return probs


# --------------------------------------------------------------------------------------------
# README
# --------------------------------------------------------------------------------------------
def readme(inp, out, container_path):
    cv = out["containerVersion"]
    ads = inp["tags"].get("google-ads")
    ga4 = inp["ga4"]
    vendors = [k for k in VENDORS if k in inp["tags"]]
    cmp = inp["cmp"]
    cinfo = CMPS.get(cmp["provider"])
    cmp_label = (cmp.get("name") or cinfo["label"]) if cinfo else None
    L = []
    w = L.append
    w("# Analytics and tracking: %s" % inp["displayName"])
    w("")
    w("Generated by wp2next (`wp2next tracking`). Edit `wp2next.json` → `tracking` and regenerate rather than "
      "editing this file or `%s` by hand." % os.path.basename(container_path))
    w("")
    w("How it works: the site code loads **Google Tag Manager**%s. The code pushes three events to the "
      "`dataLayer` (`generate_lead`, `contact_click`, `%s`), and the GTM container turns them into analytics "
      "events, ad conversions and vendor tags."
      % (" and the analytics tools listed under \"Loaded by site code\"" if inp["direct"] else "", PV_EVENT))
    w("")
    if inp["pending"] or inp["unknown"]:
        w("## Still to do before publishing")
        w("")
        if inp["pending"]:
            w("These were chosen but have no ID yet, so the container does **not** include them. Add each ID, "
              "then run `wp2next tracking` again:")
            w("")
            w("| What | Set | Where to find it |")
            w("|---|---|---|")
            for label, key, where in inp["pending"]:
                w("| %s | `%s` | %s |" % (label, key, where))
            w("")
        if inp["unknown"]:
            w("**Set up by hand.** wp2next has no built-in tag for: %s. In GTM, add each one from the Community "
              "Template Gallery (%s) or as Custom HTML with the vendor's base code. Fire it on All Pages, tick "
              "**Require additional consent** with the right consent types (`ad_storage`, `ad_user_data`, "
              "`ad_personalization` for ad pixels; `analytics_storage` for analytics), and add a `CE - %s` "
              "trigger if it needs page views on route changes. Record each one in the project's CLAUDE.md."
              % (", ".join("`%s`" % u for u in inp["unknown"]), GALLERY, PV_EVENT))
            w("")
    w("## IDs")
    w("")
    w("| What | Value |")
    w("|---|---|")
    w("| Domain | `%s` |" % inp["domain"])
    w("| Analytics | %s |" % (", ".join("`%s`" % x for x in inp["analytics"]) or "none"))
    w("| GTM container | `%s` |" % inp["gtm"])
    if ga4:
        w("| GA4 measurement ID | `%s` |" % ga4)
    elif "ga4" in inp["analytics"]:
        w("| GA4 measurement ID | not set yet |")
    if ads:
        w("| Google Ads tag | `%s` |" % ads["id"])
        w("| Ads lead conversion label | %s |" % ("`%s`" % ads["leadLabel"] if ads.get("leadLabel") else "not set"))
        w("| Ads contact-click conversion label | %s |" % ("`%s`" % ads["contactLabel"] if ads.get("contactLabel") else "not set"))
    for k in vendors:
        t = inp["tags"][k]
        extra = "".join(", %s `%s`" % (f, t[f]) for f in VENDORS[k].get("fields", {}) if t.get(f))
        w("| %s | `%s`%s |" % (VENDORS[k]["label"], t["id"], extra))
    if inp["gsc"]:
        w("| Search Console property | %s |" % ("`%s`" % inp["gscProperty"] if inp["gscProperty"] else "Domain property `%s` (to set up, see below)" % inp["domain"]))
    w("| Consent mode | `%s` |" % inp["consent"])
    if cinfo:
        w("| Consent platform (CMP) | %s%s%s |" % (cmp_label, " `%s`" % cmp["id"] if cmp.get("id") else "",
                                                 ", Google-certified" if cmp.get("googleCertified") is True else ""))
    w("| Consent defaults set by | %s |" % ("the CMP's template in GTM (Consent Initialization)" if cmp["viaGtm"]
                                           else "site code (`%s/components/chrome/ConsentHead.tsx` in the root layout), before %sGTM" % (APP, "the CMP script and " if cinfo else "")))
    w("| Loader | `%s/components/chrome/Analytics.tsx` (production only, off while `NEXT_PUBLIC_DISABLE_ANALYTICS` is set) |" % APP)
    w("| Event API | `track()` in `%s/lib/analytics.ts` |" % APP)
    w("| Click and route listener | `%s/components/chrome/AnalyticsListener.tsx` |" % APP)
    w("| Container file | `%s` |" % container_path)
    w("")
    w("## Events")
    w("")
    w("| Event | Fired by | Parameters |")
    w("|---|---|---|")
    w("| `generate_lead` | the contact form, **after** the server confirms the message was sent | %s |"
      % ", ".join("`%s`" % p for p in inp["lead"]))
    w("| `contact_click` | any `tel:` or `mailto:` link | `method`, `contact_value`, `link_location` |")
    w("| `%s` | every client-side route change after the first page (not the first page: base tags count that) | `page_path` |" % PV_EVENT)
    w("")
    w("## What is in the container")
    w("")
    if not cv["tag"]:
        w("No tags yet: nothing chosen has an ID. The triggers and variables are ready; regenerate after adding IDs.")
        w("")
    else:
        w("| Tag | Type | Fires on | Consent check |")
        w("|---|---|---|---|")
        trig_name = {INIT: "Initialization - All Pages", ALL: "All Pages", TRIG_LEAD: "generate_lead",
                     TRIG_CONTACT: "contact_click", TRIG_PV: PV_EVENT}
        for t in cv["tag"]:
            cs = t["consentSettings"]
            ctext = ", ".join(x["value"] for x in cs["consentType"]["list"]) if cs["consentStatus"] == "NEEDED" else "built in (Google tag)"
            w("| %s | `%s` | %s | %s |" % (t["name"], t["type"], trig_name.get(t["firingTriggerId"][0], t["firingTriggerId"][0]), ctext))
        w("")
    if inp["direct"]:
        w("## Loaded by site code (not in the container)")
        w("")
        w("These analytics tools load from `Analytics.tsx`, and `track()` sends `generate_lead` and `contact_click` "
          "to them directly. Setup per tool: `references/analytics-providers.md` in the wp2next skill.")
        w("")
        for k in inp["direct"]:
            w("- %s" % DIRECT[k]["label"])
        w("")
    n = 1
    w("## %d. Import and publish the container" % n)
    w("")
    w("1. Open [Google Tag Manager](https://tagmanager.google.com/) → container `%s` → **Admin** → **Import Container**." % inp["gtm"])
    w("2. Choose `%s`, workspace **Default** (or a new one), **Merge**, then **Rename conflicting tags, triggers and variables**." % os.path.basename(container_path))
    w("3. Open **Preview** (Tag Assistant) against the live or preview site. Submit a test form, click a phone link "
      "and click through two pages; check that the tags in the table above fire.")
    w("4. **Submit** → **Publish**.")
    w("5. In Vercel, remove `NEXT_PUBLIC_DISABLE_ANALYTICS` from the Production environment and redeploy.")
    w("")
    w("Import modes and conflicts: [Google help](https://support.google.com/tagmanager/answer/6106997) (checked 2026-12).")
    w("")
    n += 1
    w("## %d. Consent" % n)
    w("")
    if cmp.get("wpOnly"):
        w("**The WordPress site used `%s`, which only works inside WordPress.** Its banner, cookie scan and consent "
          "log stop at cutover. Copy its policy text into Sanity before launch, export consent records if the "
          "client needs proof of consent, and expect visitors to see a banner again after cutover." % cmp["detectedFromWp"])
        w("")
    elif cmp.get("detectedFromWp"):
        w("Detected on the WordPress site: `%s`." % cmp["detectedFromWp"])
        w("")
    if cmp["viaGtm"]:
        w("CMP: **%s**, installed as its GTM gallery template. The template sets the consent defaults and updates; "
          "the site code sets none and loads no CMP script, so there is only one set of defaults." % cmp_label)
        w("")
        w("- [ ] In GTM: %s → add %s. Enter the %s%s." % (GALLERY, cinfo["template"], cinfo["idName"],
                                                       " (`%s`)" % cmp["id"] if cmp.get("id") else ""))
        w("- [ ] Fire it on the built-in **Consent Initialization - All Pages** trigger (it runs before every other tag).")
        if inp["consent"] == "us-only":
            w("- [ ] In the template, set defaults to *granted* for visitors outside the EEA, UK and Switzerland, "
              "and turn on the US opt-out (\"Do Not Sell or Share\") and Global Privacy Control options if the "
              "template has them. Check `CONSENT_MODE` in `%s/lib/analytics.ts` is `\"us-only\"` and "
              "`CMP_VIA_GTM` is `true`." % APP)
        else:
            w("- [ ] In the template, set defaults to *denied* for `ad_storage`, `analytics_storage`, `ad_user_data` "
              "and `ad_personalization` for the EEA, UK and Switzerland (a default without a region applies to "
              "everyone else). Check `CMP_VIA_GTM` is `true` in `%s/lib/analytics.ts`." % APP)
        w("- [ ] Do not add any Custom HTML `gtag('consent','default',…)` tag: two sets of defaults conflict. "
          "This container has none.")
        w("- [ ] Template source: %s (checked 2026-12)." % cinfo["source"])
    elif cinfo:
        why = cinfo.get("note", "")
        if cinfo["template"] and inp["direct"]:
            why = ("It has a GTM template, but this site also loads analytics from the site code, which must read the "
                   "visitor's choice, so the CMP loads by script tag instead.")
        w("CMP: **%s**, loaded by a script tag in the root layout. %s Load order: consent defaults "
          "(inline, before anything) → CMP script → GTM." % (cmp_label, why))
        w("")
        w("- [ ] Check `CMP_SCRIPT` in `%s/lib/analytics.ts` holds the CMP's script URL%s and `CMP_VIA_GTM` is `false`."
          % (APP, " and %s" % cinfo["idName"] if cinfo["idName"] != "ID" else ""))
        w("- [ ] Turn on the CMP's Google Consent Mode v2 integration so it sends `gtag('consent','update',…)` "
          "after the visitor chooses. Source: %s (checked 2026-12)." % cinfo["source"])
    if inp["consent"] == "us-only":
        if not cinfo:
            w("Mode **us-only**: no cookie banner. The site sets Google Consent Mode defaults to *granted* in the GTM "
              "root layout (`ConsentHead.tsx`) before GTM starts. Non-Google tags still carry consent checks, so adding a "
              "CMP later needs no tag edits.")
            w("")
        w("- [ ] In GTM → Admin → Container Settings, tick **Enable consent overview**.")
        w("- [ ] In Tag Assistant → **Consent** tab, confirm the defaults show *granted*. If they show nothing, the "
          "non-Google tags will not fire: check `CONSENT_MODE` in `%s/lib/analytics.ts`." % APP)
        w("- [ ] Publish a privacy policy. In US states with privacy laws (California and others), offer a "
          "\"Do Not Sell or Share\" link and honor Global Privacy Control. This is common practice, not legal "
          "advice; `wp2next compliance` checks it.")
        w("- [ ] If you start advertising to, or get real traffic from, the EEA, UK or Switzerland, switch to "
          "`consent-mode-v2` (`wp2next tracking --ask`) and add a CMP.")
    else:
        if not cinfo:
            w("Mode **consent-mode-v2**, **no CMP chosen yet.** Visitors from the EEA, UK or Switzerland must agree "
              "before ad and analytics storage is used. Pick a CMP before launch (`wp2next tracking --ask`); "
              "Google lists CMPs with GTM integrations on "
              "[this page](https://support.google.com/tagmanager/answer/10718549) (checked 2026-12). Until then the "
              "site code sets *denied* defaults for the EEA, UK and Switzerland, so tags there stay blocked.")
            w("")
        w("- [ ] GTM → Admin → Container Settings → tick **Enable consent overview**.")
        w("- [ ] Non-Google tags in this container already **require additional consent** (see the table above). "
          "A tag blocked on page load does not retry by itself: add your CMP's consent-update event as an extra "
          "trigger on each `- Base` tag (the event name is in your CMP's GTM docs).")
        w("- [ ] In Tag Assistant → **Consent** tab, check defaults are *denied* before the banner and *granted* "
          "after accepting. Background: [Consent Mode](https://support.google.com/tagmanager/answer/13695607) (checked 2026-12).")
    w("")
    n += 1
    if ga4:
        w("## %d. Google Analytics 4" % n)
        w("")
        w("- [ ] Admin → Data display → **Key events**: mark `generate_lead` as a key event (you can create it by name "
          "before data arrives). Mark `contact_click` too if a call or email counts as a lead.")
        w("- [ ] Admin → Custom definitions: add an event-scoped dimension for each of %s, `method` and `link_location`."
          % ", ".join("`%s`" % p for p in inp["lead"]))
        w("- [ ] Admin → Data collection → Data retention: set event data to **14 months** (large properties are "
          "capped at 2 months).")
        w("- [ ] Data streams → Enhanced measurement: turn **Form interactions off** (it fires on any submit, even failed "
          "ones). Keep \"Page changes based on browser history events\" on: that is how GA4 counts client-side "
          "navigation. GA4 does not use `%s`, so nothing counts twice." % PV_EVENT)
        w("- [ ] Internal traffic: Data streams → Configure tag settings → Define internal traffic (office IPs), then "
          "Admin → Data filters → set the filter to **Testing**, check it, then **Active** (active filters are permanent).")
        if inp["gsc"]:
            w("- [ ] Admin → Product links → **Search Console links**: link the property, then publish the Search Console "
              "collection in Reports → Library.")
        if ads:
            w("- [ ] Admin → Product links → **Google Ads links**: link the Ads account and turn on auto-tagging in Ads. "
              "Review the key events GA marks automatically and unmark ecommerce ones a lead site does not use.")
        w("")
        w("Sources (checked 2026-12): [recommended events](https://support.google.com/analytics/answer/9267735), "
          "[enhanced measurement](https://support.google.com/analytics/answer/9216061), "
          "[data retention](https://support.google.com/analytics/answer/7667196), "
          "[internal traffic](https://support.google.com/analytics/answer/10104470).")
        w("")
        n += 1
    if ads:
        w("## %d. Google Ads" % n)
        w("")
        if not ga4:
            w("This site has **no GA4**, so Google Ads cannot import GA4 key events. The `Google Ads Conversion` tags "
              "in this container are the conversion source for bidding; without a lead label, smart bidding gets no lead signal.")
            w("")
        w("- [ ] In Google Ads → Goals → Conversions, create a **website** conversion action set up \"manually with "
          "Google Tag Manager\" for each lead type. Auto-created actions have no label and cannot be used here.")
        if not ads.get("leadLabel"):
            w("- [ ] **No lead conversion label yet.** Copy the label of the lead action and regenerate with "
              "`--tags google-ads.leadLabel=<label>` (or `tracking.tags.google-ads.leadLabel`).")
        if ga4:
            w("- [ ] Count each lead once: use either the `Google Ads Conversion - Lead` tag **or** a GA4 key event "
              "imported into Ads as the *primary* conversion, not both.")
        w("- [ ] Send a real test lead after publishing and check the conversion action's status changes to "
          "\"Recording conversions\" (can take a few hours).")
        w("- [ ] Optional: enhanced conversions for leads (needs the Conversion Linker, accepted customer data terms "
          "and auto-tagging; [Google help](https://support.google.com/google-ads/answer/11347292), checked 2026-12).")
        w("")
        n += 1
    elif not ga4 and "google-ads" not in [p[1].split(".")[2] for p in inp["pending"] if p[1].startswith("tracking.tags.")]:
        w("Note: no GA4 and no Google Ads tag. If this site ever runs Google Ads, it will need the Google Ads tag "
          "(`tracking.tags.google-ads`) for conversions, because there is no GA4 key event to import.")
        w("")
    if vendors:
        w("## %d. Other tags" % n)
        w("")
        w("Each vendor below was added as a **Custom HTML** tag with the vendor's standard base code. Custom HTML "
          "works, but the vendor's Community Template Gallery template is safer (sandboxed, updated by the vendor). "
          "To switch: in GTM go to %s, add the template named below, enter the same ID, copy the triggers "
          "(including `CE - %s` for page views) and the consent checks from the Custom HTML tags, preview, then "
          "delete the Custom HTML tags." % (GALLERY, PV_EVENT))
        w("")
        for k in vendors:
            v, t = VENDORS[k], inp["tags"][k]
            w("### %s (`%s`)" % (v["label"], t["id"]))
            w("")
            fires = ["base code on All Pages"]
            if v.get("pageview"):
                fires.append("page view on `%s`" % PV_EVENT)
            for ev, kind in (("lead", "generate_lead"), ("contact", "contact_click")):
                if v.get(ev) and (ev != "lead" or not v.get("lead_needs") or t.get(v["lead_needs"])):
                    fires.append("%s on `%s`" % ("lead event" if ev == "lead" else "contact event", kind))
            w("- Fires: %s." % ", ".join(fires))
            if v.get("lead_needs") and not t.get(v["lead_needs"]):
                w("- No lead event yet: it needs `%s` (set `tracking.tags.%s.%s` and regenerate)." % (v["lead_needs"], k, v["lead_needs"]))
            w("- Consent check: %s." % ", ".join("`%s`" % c for c in v["consent"]))
            if v.get("spa_note"):
                w("- Route changes: %s" % v["spa_note"])
            if v["template"]:
                w("- Switch to: %s." % v["template"])
            else:
                w("- No official gallery template. Keep the Custom HTML tag; it is the vendor's documented method.")
            if k == "callrail":
                w("- [DNI testing](https://support.callrail.com/hc/en-us/articles/5711381204877).")
            if k == "hubspot":
                w("- Install only one HubSpot code; a second one is ignored. With GTM the code is not in the page source; "
                  "check GTM Preview or the Network tab for `js.hs-scripts.com`. HubSpot's automatic capture of "
                  "non-HubSpot forms does not work with client-side navigation: send leads to HubSpot from the "
                  "server (Forms API with the `hubspotutk` cookie) if HubSpot should see them.")
            if not v["verified"]:
                w("- **TODO:** compare the snippet in GTM with the vendor's current base code before publishing: %s" % v["source"])
            w("")
        w("**Page views on client-side navigation.** Next.js changes pages without a full reload, so base tags "
          "fire only on the first page. `AnalyticsListener` pushes `%s` on each later page; the `- Page View` "
          "tags send it to vendors that need it. After publishing, click through three pages and check each "
          "vendor's debugger shows **exactly one** page view per page. If one doubles (the vendor also tracks "
          "history itself), pause that vendor's `- Page View` tag." % PV_EVENT)
        w("")
        n += 1
    if inp["gsc"] or inp["bing"]:
        w("## %d. Search Console%s" % (n, " and Bing" if inp["bing"] else ""))
        w("")
        if inp["gsc"]:
            w("- [ ] [Google Search Console](https://search.google.com/search-console) → Add property → **Domain** → `%s`. "
              "Add the `google-site-verification=…` TXT record at the DNS provider (on Vercel DNS: "
              "`vercel dns add %s '@' TXT \"google-site-verification=…\"`). Keep the record forever."
              % (inp["domain"], inp["domain"]))
            w("- [ ] Sitemaps → submit `https://%s/sitemap.xml`." % inp["domain"])
            w("- [ ] If URLs changed from the WordPress site, check that every old URL 301-redirects in one hop. Same URLs "
              "on the same domain need no Change of Address.")
        if inp["bing"]:
            if inp["gsc"]:
                w("- [ ] [Bing Webmaster Tools](https://www.bing.com/webmasters) → My Sites → **Import** → sign in to Search "
                  "Console. The site is verified and the sitemap imported; data appears within about 48 hours.")
            else:
                w("- [ ] [Bing Webmaster Tools](https://www.bing.com/webmasters) → add the site, verify by DNS record or "
                  "`metadata.verification.other[\"msvalidate.01\"]`, and submit `/sitemap.xml`.")
        w("")
        w("Sources (checked 2026-12): [GSC verification](https://support.google.com/webmasters/answer/9008080), "
          "[site moves](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)%s."
          % (", [Bing import](https://blogs.bing.com/webmaster/2019/9/Import-sites-from-Search-Console-to-Bing-Webmaster-Tools/)"
             if inp["bing"] else ""))
        w("")
        n += 1
    w("## %d. After launch" % n)
    w("")
    if ga4:
        w("- [ ] GA4 → Reports → Realtime shows visits and a test `generate_lead`.")
    w("- [ ] Each ad platform's debugger or events page shows the base tag, one page view per page, and the lead "
      "event after a test lead.")
    if inp["gsc"]:
        w("- [ ] One week later: Search Console → Pages shows no unexpected \"Not found (404)\" rise.")
    w("")
    return "\n".join(L)


# --------------------------------------------------------------------------------------------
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


def main():
    _utf8_stdio()
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--config", help="project wp2next.json (reads domain, displayName, tracking)")
    ap.add_argument("--gtm")
    ap.add_argument("--ga4")
    ap.add_argument("--domain")
    ap.add_argument("--analytics", help="comma list from: " + ",".join(ANALYTICS) + " (default: tracking.analytics, else ga4)")
    ap.add_argument("--ads", help="Google Ads tag ID, e.g. AW-123456789")
    ap.add_argument("--ads-label", help="Google Ads lead conversion label")
    ap.add_argument("--ads-contact-label", help="Google Ads contact-click conversion label")
    ap.add_argument("--tags", help="comma list: key=ID or key.field=value (see --list-tags)")
    ap.add_argument("--consent", help="us-only (default) or consent-mode-v2")
    ap.add_argument("--cmp", help="CMP key (%s) or a product name" % "|".join(CMPS))
    ap.add_argument("--lead-params", help="default: form_type,form_location")
    ap.add_argument("--out", default="docs/analytics/gtm-container.json")
    ap.add_argument("--readme", help="default: README.md next to --out")
    ap.add_argument("--no-readme", action="store_true")
    ap.add_argument("--list-tags", action="store_true", help="print the tag keys and exit")
    a = ap.parse_args()

    if a.list_tags:
        print("Container tags (tracking.tags.<key>):")
        print("google-ads    id=AW-…  leadLabel, contactLabel, remarketing=true|false  (aliases: %s)"
              % ", ".join(sorted(GOOGLE_ADS_KEYS - {"google-ads"})))
        for k, v in VENDORS.items():
            f = ", ".join(v.get("fields", {}))
            print("%-17s id=%s%s  (aliases: %s)" % (k, v["id_hint"], "  " + f if f else "", ", ".join(v["aliases"]) or "-"))
        print("\nLoaded by site code, not GTM (listed in the README only): %s" % ", ".join(DIRECT))
        print("CMP keys (tracking.cmp.provider): %s, none" % ", ".join(CMPS))
        return

    inp = load_inputs(a)
    validate_inputs(inp)
    out = build(inp)
    probs = validate(out)
    if probs:
        die("generated container breaks the import rules:\n  " + "\n  ".join(probs))

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with open(a.out, "w", encoding="utf-8", newline="\n") as f:
        json.dump(out, f, indent=2)
        f.write("\n")
    cv = out["containerVersion"]
    msg = "%s: %d tags, %d triggers, %d variables, consent %s" % (
        a.out, len(cv["tag"]), len(cv["trigger"]), len(cv["variable"]), inp["consent"])
    if not a.no_readme:
        rp = a.readme or os.path.join(os.path.dirname(a.out), "README.md")
        os.makedirs(os.path.dirname(rp) or ".", exist_ok=True)
        with open(rp, "w", encoding="utf-8", newline="\n") as f:
            f.write(readme(inp, out, a.out))
        msg += "; %s" % rp
    print(msg)
    if not cv["tag"]:
        print("NOTE: the container has no tags yet (no chosen tag has an ID).")
    if inp["pending"]:
        print("PENDING (no ID yet, not in the container): " + ", ".join("%s → %s" % (l, k) for l, k, _ in inp["pending"]))
    if inp["unknown"]:
        print("MANUAL (no built-in tag; set up by hand in GTM): " + ", ".join(inp["unknown"]))
    todo = [VENDORS[k]["label"] for k in VENDORS if k in inp["tags"] and not VENDORS[k]["verified"]]
    if todo:
        print("TODO: verify Custom HTML snippets against vendor docs: " + ", ".join(todo))


if __name__ == "__main__":
    main()
