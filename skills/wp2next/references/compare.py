#!/usr/bin/env python3
"""Print probe geometry/typography differences: parity/wp vs parity/next measurements.

Copy to apps/web/scripts/compare.py. Runs from any directory.

    python3 apps/web/scripts/compare.py                  # every width/page
    python3 apps/web/scripts/compare.py 1920             # every page at 1920
    python3 apps/web/scripts/compare.py 1920/ 1920/contact-us/   # exact keys (width + path)
"""
import json, sys

# Windows pipes default to the ANSI code page, which can't encode the delta sign in the output.
if hasattr(sys.stdout, "reconfigure") and not sys.stdout.isatty():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from pathlib import Path

PARITY = Path(__file__).resolve().parent.parent / "parity"
wp = json.loads((PARITY / "wp" / "measurements.json").read_text(encoding="utf-8"))
nx = json.loads((PARITY / "next" / "measurements.json").read_text(encoding="utf-8"))

args = sys.argv[1:]
keys = [k for k in wp if not args or any(k == a or (a.isdigit() and k.startswith(a + "/")) for a in args)]
PROPS = ["fontSize", "lineHeight", "fontWeight", "fontFamily", "color", "paddingTop", "paddingBottom", "paddingLeft", "marginTop", "marginBottom"]

for k in keys:
    a, b = wp.get(k, {}), nx.get(k, {})
    if not b:
        print(f"== {k}\n  not captured on next"); continue
    out = []
    for probe in a:
        if probe == "docHeight":
            if a[probe] != b.get(probe): out.append(f"  docHeight {a[probe]} -> {b.get(probe)}")
            continue
        if probe not in b:
            out.append(f"  {probe}: MISSING in next"); continue
        pa, pb = a[probe], b[probe]
        box = [round(y - x, 1) for x, y in zip(pa["box"], pb["box"])]
        # Font stacks differ in fallbacks; compare the first family only.
        diffs = [f"{p}: {pa[p]} -> {pb[p]}" for p in PROPS if pa[p] != pb[p] and not (p == "fontFamily" and pa[p].split(",")[0].strip('"') == pb[p].split(",")[0].strip('"'))]
        if any(abs(v) > 0.5 for v in box) or diffs:
            out.append(f"  {probe:12} box {pa['box']} Δ{box}  " + "; ".join(diffs))
    if out:
        print(f"== {k}"); print("\n".join(out))
