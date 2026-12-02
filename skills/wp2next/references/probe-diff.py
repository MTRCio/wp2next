#!/usr/bin/env python3
"""One line per page: document-height delta and every probe box off by more than 0.5px (Next − WP).

    python3 scripts/probe-diff.py 1440 [path-substring]
"""
import json, sys

# Windows pipes default to the ANSI code page, which can't encode the delta sign in the output.
if hasattr(sys.stdout, "reconfigure") and not sys.stdout.isatty():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

w = sys.argv[1] if len(sys.argv) > 1 else "1440"
only = sys.argv[2] if len(sys.argv) > 2 else ""
wp = json.load(open("parity/wp/measurements.json", encoding="utf-8"))
nx = json.load(open("parity/next/measurements.json", encoding="utf-8"))
for k in [k for k in nx if k.startswith(w + "/") and only in k]:
    a, b = wp.get(k, {}), nx[k]
    d = b["docHeight"] - a.get("docHeight", 0)
    bad = []
    for p in b:
        if p == "docHeight" or p not in a:
            continue
        da = [round(x - y, 1) for x, y in zip(b[p]["box"], a[p]["box"])]
        if any(abs(x) > 0.5 for x in da):
            bad.append(f"{p}{da}")
    missing = [p for p in a if p != "docHeight" and p not in b]
    print(f"{k:24} docΔ={d:+7.1f}  {' '.join(bad)}" + (f"  missing={missing}" if missing else ""))
