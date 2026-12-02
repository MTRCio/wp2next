#!/usr/bin/env python3
"""Export the WordPress content a port needs into content/wordpress-site/export.json.

Copy to scripts/export-wp.py at the repo root.

Read-only: SELECT queries against Local's MySQL, so the site must be running in Local. Works on
macOS, Linux and Windows (Python 3.9+, standard library only). The connection is found from Local's
own files: the site's socket on macOS/Linux when it exists, else TCP to 127.0.0.1 on the port Local
assigned (always TCP on Windows). Override with --port (the Port on the site's Database tab),
--socket, --mysql (path to the mysql client), --local-data (Local's app-data folder).
WSL (Local on Windows, this script in WSL with mirrored networking): Local's data folder is read from
the Windows side (%APPDATA%\\Local, seen as /mnt/c/Users/<you>/AppData/Roaming/Local); pass
--local-data or set WP2NEXT_LOCAL_DATA if it isn't found, or --port.

Tables that hold personal data are never read: wp_users, wp_usermeta, wp_comments*, wp_gf_entry*,
and other form-entry/order tables (Elementor's wp_e_submissions*, WPForms' wp_wpforms_entries*).
Form *configuration* is exported, because WP recipients/subjects have to be reproduced in the forms
adapter (webhook target or Resend env): Gravity Forms (wp_gf_form_meta), CF7 (_mail), Elementor Pro
form widgets (inside _elementor_data, including elementor_library popups/templates) and WPForms
(the wpforms post's JSON: notifications + fields). Only names, recipients, subjects and field
definitions are kept; never submitted values.

    python3 scripts/export-wp.py --site ~/"Local Sites/{LOCAL_SLUG}"
    python3 scripts/export-wp.py --code {code}                  # site = ~/Local Sites/{code} (LOCAL_SLUG defaults to the code)
    python3 scripts/export-wp.py --code {code} --post-types page,post,my_cpt
    py scripts/export-wp.py --site "$env:USERPROFILE\\Local Sites\\{LOCAL_SLUG}"   # Windows PowerShell
    python3 scripts/export-wp.py --site ... --port 10011                       # TCP, port from Local's Database tab
    python3 scripts/export-wp.py --site ... --print-connection                 # how it connects (no password)
    python3 scripts/export-wp.py --site ... --sql "SELECT post_type, COUNT(*) FROM wp_posts GROUP BY 1"
        (read-only inventory query: SELECT/SHOW/DESCRIBE/EXPLAIN/WITH only; prints mysql's table)

Theme-specific bits are derived, not hardcoded:
  - theme_mods_<stylesheet> is read for the active (child) theme, and for the parent if different
  - postmeta with the theme's prefixes (<template>_*, _<template>_*) is kept alongside Yoast meta
  - content post types default to every non-internal type present in wp_posts
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "content" / "wordpress-site" / "export.json"

# Post types that are WP/plugin plumbing, never content.
INTERNAL_TYPES = {
    "revision", "nav_menu_item", "attachment", "custom_css", "customize_changeset", "oembed_cache",
    "user_request", "wp_global_styles", "wp_navigation", "wp_template", "wp_template_part",
    "wp_font_family", "wp_font_face", "acf-field", "acf-field-group", "wpcf7_contact_form",
    "elementor_library", "shop_order", "shop_order_refund", "flamingo_inbound", "flamingo_contact",
    "wpforms", "wpforms_log", "scheduled-action",
}


# --- Connecting to Local's MySQL -----------------------------------------------------------------
# macOS/Linux: Local's MySQL listens on a socket in its run folder (and on a TCP port).
# Windows: TCP only, on the port shown in the site's Database tab; the port can change when Local
# restarts, so it is read from Local's sites.json every time instead of being remembered.
# sites.json layout (checked 2026-12 on Local for macOS): {"<siteId>": {"name", "path",
#   "services": {"mysql": {"version", "ports": {"MYSQL": [port]}}}, "mysql": {"database", "user", "password"}}}.
# UNVERIFIED that Local for Windows writes the same layout to %APPDATA%\Local\sites.json, and where it
# keeps the bundled mysql.exe; --port / --mysql override both.

IS_WIN = os.name == "nt"


def is_wsl() -> bool:
    """Linux inside WSL (same test as scripts/fsutil.py is_wsl)."""
    if IS_WIN or not sys.platform.startswith("linux"):
        return False
    try:
        with open("/proc/version", encoding="utf-8", errors="replace") as fh:
            return "microsoft" in fh.read().lower()
    except OSError:
        return False


IS_WSL = is_wsl()


def win_to_wsl(p: str) -> str:
    """C:\\Users\\me\\x -> /mnt/c/Users/me/x (WSL's default automount). Other paths unchanged."""
    m = re.match(r"^([A-Za-z]):[\\/](.*)$", p or "")
    if not m:
        return p
    return "/mnt/%s/%s" % (m.group(1).lower(), m.group(2).replace("\\", "/"))


def _wsl_appdata():
    """Windows %APPDATA% as a WSL path, or None."""
    try:
        r = subprocess.run(["cmd.exe", "/c", "echo %APPDATA%"], capture_output=True, encoding="utf-8",
                           errors="replace", timeout=10, cwd="/mnt/c" if os.path.isdir("/mnt/c") else None)
        win = r.stdout.strip()
        if r.returncode == 0 and win and "%" not in win:
            w = subprocess.run(["wslpath", "-u", win], capture_output=True, encoding="utf-8",
                               errors="replace", timeout=10)
            if w.returncode == 0 and w.stdout.strip():
                return w.stdout.strip()
            return win_to_wsl(win)
    except (OSError, subprocess.SubprocessError):
        pass
    return None


class Conn:
    """How to reach the database. Exactly one of socket or port is set."""

    def __init__(self, socket=None, host="127.0.0.1", port=None, user="root", password="root", database="local"):
        self.socket, self.host, self.port = socket, host, port
        self.user, self.password, self.database = user, password, database

    def args(self):
        # Local's database login is root/root and not secret, so it goes on the command line as before
        # (works with every mysql/mariadb client; MYSQL_PWD is deprecated). mysql's warning is filtered.
        a = ["--user=%s" % self.user, "--password=%s" % self.password, "--default-character-set=utf8mb4"]
        if self.socket:
            a += ["--protocol=SOCKET", "--socket=%s" % self.socket]
        else:
            a += ["--protocol=TCP", "--host=%s" % self.host, "--port=%s" % self.port]
        return a

    def describe(self):
        where = ("socket %s" % self.socket) if self.socket else ("%s:%s" % (self.host, self.port))
        return "%s, user %s, database %s" % (where, self.user, self.database)


def local_data_dir() -> Path:
    """Local's app-data folder (holds sites.json, run/ and lightning-services/)."""
    if os.environ.get("WP2NEXT_LOCAL_DATA"):
        return Path(os.path.expanduser(os.environ["WP2NEXT_LOCAL_DATA"]))
    if IS_WIN:
        return Path(os.environ.get("APPDATA") or Path.home() / "AppData" / "Roaming") / "Local"
    if IS_WSL:
        # Local runs on Windows; its sites.json is on the Windows side (/mnt/c/Users/<you>/AppData/...).
        appdata = _wsl_appdata()
        if appdata and (Path(appdata) / "Local").is_dir():
            return Path(appdata) / "Local"
        hits = sorted(Path("/mnt/c/Users").glob("*/AppData/Roaming/Local/sites.json"))
        if len(hits) == 1:
            return hits[0].parent
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "Local"
    return Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / "Local"


def _same_path(a, b) -> bool:
    try:
        a, b = str(a), str(b)
        if IS_WSL:   # sites.json stores C:\\Users\\... paths; WSL sees them as /mnt/c/Users/...
            a, b = win_to_wsl(a), win_to_wsl(b)
        na = os.path.normcase(os.path.realpath(os.path.expanduser(a)))
        nb = os.path.normcase(os.path.realpath(os.path.expanduser(b)))
        if IS_WSL and na.startswith("/mnt/") and nb.startswith("/mnt/"):
            na, nb = na.lower(), nb.lower()   # Windows drives are case-insensitive
        return na.rstrip("\\/") == nb.rstrip("\\/")
    except (OSError, ValueError):
        return False


def find_local_site(sites: dict, site: Path | None = None, name: str | None = None):
    """Return (site_id, entry) from a parsed sites.json, matched by folder, else by name. None if absent."""
    if not isinstance(sites, dict):
        return None
    if site is not None:
        for sid, e in sites.items():
            if isinstance(e, dict) and e.get("path") and _same_path(e["path"], site):
                return sid, e
    for want in [name, site.name if site is not None else None]:
        if not want:
            continue
        for sid, e in sites.items():
            if isinstance(e, dict) and str(e.get("name", "")).lower() == want.lower():
                return sid, e
    return None


def site_mysql_port(entry: dict):
    """The MySQL TCP port Local assigned to this site, or None."""
    services = entry.get("services") if isinstance(entry.get("services"), dict) else {}
    for name, svc in services.items():
        if not isinstance(svc, dict) or not (svc.get("role") == "db" or name in ("mysql", "mariadb")):
            continue
        ports = svc.get("ports") if isinstance(svc.get("ports"), dict) else {}
        for key in ("MYSQL", "MARIADB", "mysql"):
            p = ports.get(key)
            if isinstance(p, list) and p:
                p = p[0]
            if isinstance(p, (int, str)) and str(p).isdigit():
                return int(p)
    return None


def site_db_service(entry: dict):
    """(service name, version) of the site's database, e.g. ("mysql", "8.0.35+4")."""
    services = entry.get("services") if isinstance(entry.get("services"), dict) else {}
    for name, svc in services.items():
        if isinstance(svc, dict) and (svc.get("role") == "db" or name in ("mysql", "mariadb")):
            return svc.get("name") or name, svc.get("version") or ""
    return None, ""


def mysql_from_envrc(envrc_text: str):
    """(mysql binary, socket) from the .envrc Local writes on macOS/Linux; either may be None."""
    mysql = sock = None
    for m in re.finditer(r'PATH="([^"]+)', envrc_text):
        for part in re.split(r"[:;]", m.group(1)):
            if re.search(r"(mysql|mariadb)[^/\\]*[/\\]bin", part, re.I):
                for exe in ("mysql", "mysql.exe", "mariadb", "mariadb.exe"):
                    if Path(part, exe).is_file():
                        mysql = str(Path(part, exe))
                        break
            if mysql:
                break
        if mysql:
            break
    home = re.search(r'MYSQL_HOME="([^"]+)"', envrc_text)
    if home:
        sock = str(Path(home.group(1)).parent.parent / "mysql" / "mysqld.sock")
    return mysql, sock


def bundled_mysql(data_dir: Path, service: str | None, version: str):
    """Local's bundled client: lightning-services/<service>-<version>/bin/<platform>/bin/mysql[.exe]."""
    exe = ["mysql.exe", "mariadb.exe"] if IS_WIN else ["mysql", "mariadb"]
    roots = [data_dir / "lightning-services"]
    if IS_WIN:   # UNVERIFIED location on Windows; both are searched
        roots.append(Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Local" / "resources" / "extraResources" / "lightning-services")
    pats = []
    if service and version:
        pats.append("%s-%s" % (service, version))
    if service:
        pats.append("%s-*" % service)
    pats += ["mysql-*", "mariadb-*"]
    for root in roots:
        if not root.is_dir():
            continue
        for pat in pats:
            for svc_dir in sorted(root.glob(pat), reverse=True):
                for e in exe:
                    hits = sorted(svc_dir.glob("bin/*/bin/" + e)) + sorted(svc_dir.glob("bin/" + e))
                    if hits:
                        return str(hits[0])
    return None


def connect(site: Path | None = None, code: str | None = None, host: str | None = None, port: int | None = None,
            socket: str | None = None, mysql: str | None = None, user: str | None = None,
            password: str | None = None, database: str | None = None, data_dir: Path | None = None):
    """Work out the mysql client and connection for a Local site. Returns (mysql_path, Conn)."""
    data_dir = data_dir or local_data_dir()
    entry, sid = {}, None
    sites_json = data_dir / "sites.json"
    if sites_json.is_file():
        try:
            hit = find_local_site(json.loads(sites_json.read_text(encoding="utf-8")), site, code)
        except (OSError, ValueError):
            hit = None
        if hit:
            sid, entry = hit
            if site is None and entry.get("path"):
                site = Path(os.path.expanduser(win_to_wsl(entry["path"]) if IS_WSL else entry["path"]))
    db = entry.get("mysql") if isinstance(entry.get("mysql"), dict) else {}
    c = Conn(user=user or db.get("user") or "root",
             password=password if password is not None else (db.get("password") or "root"),
             database=database or db.get("database") or "local")

    env_mysql = env_sock = None
    envrc = site / "app" / ".envrc" if site is not None else None
    if envrc is not None and envrc.is_file():
        env_mysql, env_sock = mysql_from_envrc(envrc.read_text(encoding="utf-8", errors="replace"))

    service, version = site_db_service(entry)
    exe = (mysql or env_mysql or bundled_mysql(data_dir, service, version)
           or shutil.which("mysql") or shutil.which("mariadb"))
    if not exe:
        raise SystemExit("mysql client not found. Start the site in Local, or pass --mysql PATH (Local bundles "
                         "one under %s), or install a MySQL client." % (data_dir / "lightning-services"))

    if socket:
        c.socket = socket
    elif host or port:
        c.host, c.port = host or "127.0.0.1", port or site_mysql_port(entry)
        if not c.port:
            raise SystemExit("pass --port (the Port on the site's Database tab in Local).")
    else:
        cands = [] if (IS_WIN or IS_WSL) else [env_sock] + ([str(data_dir / "run" / sid / "mysql" / "mysqld.sock")] if sid else [])
        live = next((s for s in cands if s and socket_alive(s)), None)
        if live:
            c.socket = live
        else:
            c.port = site_mysql_port(entry)
            if not c.port:
                raise SystemExit(
                    "cannot find the database for %s in Local's sites.json (%s). Pass --port N with the Port from "
                    "the site's Database tab in Local." % (site or code or "this site", sites_json))
            if not tcp_alive(c.host, c.port):
                raise SystemExit(
                    "nothing is listening on %s:%s. Start the site in Local and retry; if it is running, pass "
                    "--port N with the Port from the site's Database tab (it can change when Local restarts)."
                    % (c.host, c.port))
    return exe, c


def socket_alive(path: str) -> bool:
    """True when a server accepts connections on this Unix socket (a stale file is left behind when
    Local stops a site)."""
    import socket as _s
    if IS_WIN or not hasattr(_s, "AF_UNIX") or not Path(path).exists():
        return False
    try:
        with _s.socket(_s.AF_UNIX, _s.SOCK_STREAM) as so:
            so.settimeout(2)
            so.connect(path)
        return True
    except OSError:
        return False


def tcp_alive(host: str, port: int) -> bool:
    import socket as _s
    try:
        with _s.create_connection((host, int(port)), timeout=2):
            return True
    except OSError:
        return False


def mysql_env(site: Path):
    """Backward-compatible: (mysql, connection) for query(). Older code passed a socket path."""
    return connect(site=site)


def run_mysql(mysql: str, conn, sql: str, extra=("-N", "--raw")) -> str:
    if isinstance(conn, (str, os.PathLike)):   # old callers pass the socket path
        conn = Conn(socket=str(conn))
    # The SQL goes in on stdin, not as `-e SQL`: Windows caps a command line at 32,767 characters and
    # mysql.exe reads argv in the ANSI code page (non-ASCII text in a query would be garbled).
    text = sql.rstrip()
    if not text.endswith(";"):
        text += ";"
    try:
        r = subprocess.run(
            [mysql] + conn.args() + [conn.database] + list(extra),
            input=text + "\n", capture_output=True, encoding="utf-8", errors="replace",
        )
    except OSError as e:
        raise SystemExit("cannot start the mysql client %s: %s. Pass --mysql PATH to the client." % (mysql, e))
    if r.returncode != 0:
        err = "\n".join(l for l in r.stderr.splitlines() if "password on the command line" not in l)
        raise SystemExit("mysql failed (%s): %s" % (conn.describe(), err.strip() or "exit %d" % r.returncode))
    return r.stdout


def query(mysql: str, conn, sql: str):
    """Run one query that returns a single JSON value, and parse it."""
    out = run_mysql(mysql, conn, sql).strip()
    return json.loads(out) if out and out != "NULL" else []


READ_ONLY = re.compile(r"^\s*(SELECT|SHOW|DESCRIBE|DESC|EXPLAIN|WITH)\b", re.I)


def sql_list(values) -> str:
    return ",".join("'" + v.replace("'", "''") + "'" for v in values) or "''"


def like_escape(prefix: str) -> str:
    return prefix.replace("\\", "\\\\").replace("_", "\\_").replace("%", "\\%")


# --- Form configuration parsers (pure functions; unit-tested without MySQL) ------------------------
# UNVERIFIED against a live Elementor Pro / WPForms site: field names follow the plugins' stored
# formats (Elementor form widget settings; WPForms post_content JSON). Report mismatches via
# `wp2next feedback`.

ELEMENTOR_FORM_KEYS = ("form_name", "email_to", "email_subject", "email_to_cc", "email_to_bcc",
                       "email_to_2", "email_subject_2", "submit_actions")


def _json_or_none(text):
    if isinstance(text, (list, dict)):
        return text
    try:
        return json.loads(text) if text else None
    except (TypeError, ValueError):
        return None


def _walk_elementor(nodes):
    """Yield every element dict in an Elementor element tree (sections/containers/columns/widgets)."""
    stack = list(nodes) if isinstance(nodes, list) else [nodes]
    while stack:
        n = stack.pop(0)
        if not isinstance(n, dict):
            continue
        yield n
        kids = n.get("elements")
        if isinstance(kids, list):
            stack[0:0] = kids


def parse_elementor_forms(rows):
    """rows: [{postId, postType, title, data}] where data is the raw _elementor_data string.
    Returns one config dict per form widget (no submitted values)."""
    out = []
    for r in rows or []:
        tree = _json_or_none(r.get("data"))
        if tree is None:
            continue
        for el in _walk_elementor(tree):
            if el.get("widgetType") != "form":
                continue
            st = el.get("settings") if isinstance(el.get("settings"), dict) else {}
            form = {"postId": r.get("postId"), "postType": r.get("postType"), "postTitle": r.get("title"),
                    "widgetId": el.get("id")}
            for k in ELEMENTOR_FORM_KEYS:
                if k in st:
                    form[k] = st[k]
            if "email_to" not in form:
                form["email_to"] = None
                form["note"] = "email_to not set: Elementor sends to the site admin email (Settings → General)"
            fields = []
            for f in st.get("form_fields") or []:
                if isinstance(f, dict):
                    fields.append({k: f[k] for k in ("custom_id", "field_label", "field_type", "required", "placeholder")
                                   if k in f})
            form["fields"] = fields
            out.append(form)
    return out


def parse_wpforms(rows):
    """rows: [{id, title, status, content}] where content is the wpforms post_content JSON.
    Returns notification recipients/subjects and field definitions only."""
    out = []
    for r in rows or []:
        data = _json_or_none(r.get("content"))
        if not isinstance(data, dict):
            continue
        settings = data.get("settings") if isinstance(data.get("settings"), dict) else {}
        notes = settings.get("notifications")
        notes = notes.values() if isinstance(notes, dict) else notes if isinstance(notes, list) else []
        notifications = [
            {k: n[k] for k in ("notification_name", "email", "carboncopy", "subject", "sender_name", "replyto")
             if k in n}
            for n in notes if isinstance(n, dict)
        ]
        fields = data.get("fields")
        fields = fields.values() if isinstance(fields, dict) else fields if isinstance(fields, list) else []
        out.append({
            "id": r.get("id"), "title": settings.get("form_title") or r.get("title"), "status": r.get("status"),
            "notificationsEnabled": settings.get("notification_enable"),
            "notifications": notifications,
            "fields": [{k: f[k] for k in ("id", "type", "label", "required") if k in f}
                       for f in fields if isinstance(f, dict)],
        })
    return out


def utf8_stdio():
    """Print UTF-8 when output is piped (Windows pipes default to the ANSI code page)."""
    for st in (sys.stdout, sys.stderr):
        enc = (getattr(st, "encoding", "") or "").lower().replace("-", "")
        if enc != "utf8" and hasattr(st, "reconfigure"):
            try:
                st.reconfigure(errors="replace") if st.isatty() else st.reconfigure(encoding="utf-8", errors="replace")
            except (OSError, ValueError):
                pass


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(description="Export WordPress content from a Local site (read-only).")
    ap.add_argument("--code", help="client code; site defaults to ~/Local Sites/<code> (or the Local site named <code>)")
    ap.add_argument("--site", help="path to the Local site folder (the one holding app/public)")
    ap.add_argument("--post-types", help="comma list overriding the auto-detected content types")
    ap.add_argument("--out", help="output file (default content/wordpress-site/export.json at the repo root)")
    g = ap.add_argument_group("connection (normally found automatically)")
    g.add_argument("--host", help="MySQL host for TCP (default 127.0.0.1)")
    g.add_argument("--port", type=int, help="MySQL TCP port: the Port on the site's Database tab in Local")
    g.add_argument("--socket", help="MySQL socket file (macOS/Linux)")
    g.add_argument("--mysql", help="path to the mysql client (Local bundles one)")
    g.add_argument("--user", help="MySQL user (default from Local, usually root)")
    g.add_argument("--database", help="database name (default from Local, usually local)")
    g.add_argument("--local-data", help="Local's app-data folder (default: per OS; env WP2NEXT_LOCAL_DATA)")
    ap.add_argument("--print-connection", action="store_true", help="print how it would connect and exit")
    ap.add_argument("--sql", help="run one read-only query, print the result table and exit")
    return ap


def main(argv=None) -> None:
    utf8_stdio()
    ap = build_parser()
    args = ap.parse_args(argv)
    if not args.site and not args.code:
        ap.error("pass --site or --code")
    site = Path(os.path.expanduser(args.site)) if args.site else None
    if site is None:
        default = Path(os.path.expanduser("~")) / "Local Sites" / args.code
        site = default if default.exists() else None
    mysql, conn = connect(site=site, code=args.code, host=args.host, port=args.port, socket=args.socket,
                          mysql=args.mysql, user=args.user, password=os.environ.get("WP2NEXT_DB_PASSWORD"),
                          database=args.database,
                          data_dir=Path(os.path.expanduser(args.local_data)) if args.local_data else None)
    if args.print_connection:
        print("mysql: %s\nconnection: %s" % (mysql, conn.describe()))
        return
    if args.sql:
        if not READ_ONLY.match(args.sql):
            ap.error("--sql runs read-only queries only (SELECT, SHOW, DESCRIBE, EXPLAIN, WITH)")
        sys.stdout.write(run_mysql(mysql, conn, args.sql, extra=("--table",)))
        return
    out_path = Path(args.out) if args.out else OUT
    q = lambda sql: query(mysql, conn, sql)  # noqa: E731

    theme = q(
        """SELECT JSON_OBJECTAGG(option_name, option_value) FROM wp_options
           WHERE option_name IN ('stylesheet','template')"""
    )
    stylesheet, template = theme.get("stylesheet"), theme.get("template")
    themes = [t for t in dict.fromkeys([stylesheet, template]) if t]

    if args.post_types:
        content_types = [t.strip() for t in args.post_types.split(",") if t.strip()]
    else:
        present = q("SELECT JSON_ARRAYAGG(t) FROM (SELECT DISTINCT post_type t FROM wp_posts) x")
        content_types = sorted(t for t in present if t not in INTERNAL_TYPES)

    posts = q(
        f"""SELECT JSON_ARRAYAGG(JSON_OBJECT(
              'id', ID, 'type', post_type, 'status', post_status, 'slug', post_name,
              'title', post_title, 'date', DATE_FORMAT(post_date_gmt, '%Y-%m-%dT%H:%i:%sZ'),
              'modified', DATE_FORMAT(post_modified_gmt, '%Y-%m-%dT%H:%i:%sZ'),
              'excerpt', post_excerpt, 'parent', post_parent, 'menuOrder', menu_order,
              'content', post_content))
            FROM wp_posts WHERE post_type IN ({sql_list(content_types)}) AND post_status IN ('publish','draft','private')"""
    )

    # The exported posts, as a subquery: an inline ID list can outgrow the command line on big sites.
    ids = (f"SELECT ID FROM wp_posts WHERE post_type IN ({sql_list(content_types)}) "
           "AND post_status IN ('publish','draft','private')")
    theme_meta = " OR ".join(
        f"meta_key LIKE '{like_escape(t)}\\_%' OR meta_key LIKE '\\_{like_escape(t)}\\_%'" for t in themes
    )
    meta = q(
        f"""SELECT JSON_ARRAYAGG(JSON_OBJECT('postId', post_id, 'key', meta_key, 'value', meta_value))
            FROM wp_postmeta WHERE post_id IN ({ids})
              AND (meta_key LIKE '\\_yoast\\_wpseo\\_%' {('OR ' + theme_meta) if theme_meta else ''}
                   OR meta_key IN ('_wp_page_template','_thumbnail_id','_elementor_edit_mode'))"""
    )
    by_post: dict[int, dict[str, str]] = {}
    for m in meta:
        by_post.setdefault(m["postId"], {})[m["key"]] = m["value"]
    for p in posts:
        p["meta"] = by_post.get(p["id"], {})

    terms = q(
        """SELECT JSON_ARRAYAGG(JSON_OBJECT('termId', t.term_id, 'name', t.name, 'slug', t.slug,
              'taxonomy', tt.taxonomy, 'description', tt.description, 'parent', tt.parent, 'count', tt.count))
            FROM wp_terms t JOIN wp_term_taxonomy tt ON tt.term_id = t.term_id
            WHERE tt.taxonomy NOT IN ('wp_theme','wp_template_part_area')"""
    )
    relationships = q(
        f"""SELECT JSON_ARRAYAGG(JSON_OBJECT('postId', tr.object_id, 'termId', tt.term_id, 'taxonomy', tt.taxonomy))
            FROM wp_term_relationships tr JOIN wp_term_taxonomy tt ON tt.term_taxonomy_id = tr.term_taxonomy_id
            WHERE tr.object_id IN ({ids}) AND tt.taxonomy <> 'nav_menu'"""
    )

    menu_items = q(
        """SELECT JSON_ARRAYAGG(JSON_OBJECT('id', p.ID, 'title', p.post_title, 'order', p.menu_order,
              'menuId', tt.term_id,
              'type', (SELECT meta_value FROM wp_postmeta WHERE post_id = p.ID AND meta_key = '_menu_item_type'),
              'object', (SELECT meta_value FROM wp_postmeta WHERE post_id = p.ID AND meta_key = '_menu_item_object'),
              'objectId', (SELECT meta_value FROM wp_postmeta WHERE post_id = p.ID AND meta_key = '_menu_item_object_id'),
              'parentItem', (SELECT meta_value FROM wp_postmeta WHERE post_id = p.ID AND meta_key = '_menu_item_menu_item_parent'),
              'url', (SELECT meta_value FROM wp_postmeta WHERE post_id = p.ID AND meta_key = '_menu_item_url'),
              'classes', (SELECT meta_value FROM wp_postmeta WHERE post_id = p.ID AND meta_key = '_menu_item_classes')))
            FROM wp_posts p
            JOIN wp_term_relationships tr ON tr.object_id = p.ID
            JOIN wp_term_taxonomy tt ON tt.term_taxonomy_id = tr.term_taxonomy_id AND tt.taxonomy = 'nav_menu'
            WHERE p.post_type = 'nav_menu_item' AND p.post_status = 'publish'"""
    )

    attachments = q(
        """SELECT JSON_ARRAYAGG(JSON_OBJECT('id', p.ID, 'title', p.post_title, 'mime', p.post_mime_type,
              'parent', p.post_parent,
              'file', (SELECT meta_value FROM wp_postmeta WHERE post_id = p.ID AND meta_key = '_wp_attached_file'),
              'alt', (SELECT meta_value FROM wp_postmeta WHERE post_id = p.ID AND meta_key = '_wp_attachment_image_alt')))
            FROM wp_posts p WHERE p.post_type = 'attachment'"""
    )

    option_names = [
        "blogname", "blogdescription", "siteurl", "home", "page_on_front", "page_for_posts", "show_on_front",
        "permalink_structure", "category_base", "tag_base", "posts_per_page", "date_format", "time_format",
        "stylesheet", "template", "active_plugins", "sidebars_widgets", "nav_menu_locations",
        "wpseo", "wpseo_titles", "wpseo_social", "ihaf_insert_header", "ihaf_insert_footer",
        "widget_text", "widget_custom_html", "widget_block", "widget_media_image", "widget_nav_menu",
    ] + [f"theme_mods_{t}" for t in themes]
    options = q(
        f"""SELECT JSON_OBJECTAGG(option_name, option_value) FROM wp_options
            WHERE option_name IN ({sql_list(option_names)})"""
    )

    custom_css = q(
        """SELECT JSON_ARRAYAGG(JSON_OBJECT('id', ID, 'slug', post_name, 'css', post_content))
            FROM wp_posts WHERE post_type = 'custom_css' AND post_status = 'publish'"""
    )

    # Form configuration only (never entries). Gravity Forms if installed; CF7 forms are posts.
    forms = []
    has_gf = q(
        f"""SELECT JSON_ARRAYAGG(table_name) FROM information_schema.tables
           WHERE table_schema = {sql_list([conn.database])} AND table_name IN ('wp_gf_form','wp_gf_form_meta')"""
    )
    if has_gf and len(has_gf) == 2:
        forms = q(
            """SELECT JSON_ARRAYAGG(JSON_OBJECT('id', f.id, 'title', f.title, 'active', f.is_active,
                  'display', m.display_meta, 'notifications', m.notifications, 'confirmations', m.confirmations))
                FROM wp_gf_form f JOIN wp_gf_form_meta m ON m.form_id = f.id WHERE f.is_trash = 0"""
        )
    cf7 = q(
        """SELECT JSON_ARRAYAGG(JSON_OBJECT('id', ID, 'title', post_title, 'form', post_content,
              'mail', (SELECT meta_value FROM wp_postmeta WHERE post_id = ID AND meta_key = '_mail')))
            FROM wp_posts WHERE post_type = 'wpcf7_contact_form' AND post_status = 'publish'"""
    )

    # Elementor Pro form widgets: configuration from _elementor_data (pages, posts and
    # elementor_library popups/templates). Submissions (wp_e_submissions*) are never read.
    elementor_rows = q(
        """SELECT JSON_ARRAYAGG(JSON_OBJECT('postId', p.ID, 'postType', p.post_type, 'title', p.post_title,
              'data', m.meta_value))
            FROM wp_postmeta m JOIN wp_posts p ON p.ID = m.post_id
            WHERE m.meta_key = '_elementor_data' AND m.meta_value LIKE '%"widgetType":"form"%'
              AND p.post_status IN ('publish','draft','private') AND p.post_type <> 'revision'"""
    )
    elementor_forms = parse_elementor_forms(elementor_rows)
    # WPForms: the form definition is JSON in the wpforms post's post_content. Entries are never read.
    wpforms = parse_wpforms(q(
        """SELECT JSON_ARRAYAGG(JSON_OBJECT('id', ID, 'title', post_title, 'status', post_status,
              'content', post_content))
            FROM wp_posts WHERE post_type = 'wpforms' AND post_status IN ('publish','draft','private')"""
    ))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(
            {
                "theme": {"stylesheet": stylesheet, "template": template},
                "contentTypes": content_types,
                "posts": sorted(posts, key=lambda p: (p["type"], p["id"])),
                "terms": terms,
                "relationships": relationships,
                "menuItems": sorted(menu_items or [], key=lambda m: (m["menuId"], m["order"])),
                "attachments": attachments,
                "options": options,
                "customCss": custom_css,
                "forms": {"gravityForms": forms, "cf7": cf7, "elementor": elementor_forms, "wpforms": wpforms},
            },
            indent=2,
            ensure_ascii=False,
        )
        + "\n")
    counts: dict[str, int] = {}
    for p in posts:
        counts[p["type"]] = counts.get(p["type"], 0) + 1
    print(
        f"wrote {out_path}: theme {stylesheet}"
        f"{f' (parent {template})' if template != stylesheet else ''}, {counts}, {len(terms)} terms, "
        f"{len(attachments)} attachments, {len(forms)} GF forms, {len(cf7)} CF7 forms, "
        f"{len(elementor_forms)} Elementor forms, {len(wpforms)} WPForms forms"
    )


if __name__ == "__main__":
    main()
