#!/usr/bin/env bash
# Kept for older instructions: secrets.sh is now secrets.py (same verbs; also works in PowerShell). See secrets.py --help.
d=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); for p in python3 python py; do "$p" -c 'import sys; sys.exit(sys.version_info < (3, 9))' >/dev/null 2>&1 && exec "$p" "$d/secrets.py" "$@"; done
echo "secrets.sh: Python 3.9+ not found (tried python3, python, py). Install Python, then run secrets.py directly." >&2; exit 2
