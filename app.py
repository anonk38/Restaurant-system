"""Ghoroa Restaurant - management, QR menu book, kitchen display and POS billing.

Flask + SQLite, no build step. Entry point for PythonAnywhere is wsgi.py.
"""
import os
import re
import secrets
import time
from datetime import timedelta

from flask import (Flask, abort, g, jsonify, redirect, render_template, request, send_from_directory, session, url_for)
from werkzeug.security import check_password_hash

import db as dbm
import helpers as H
from helpers import get_db, row, rows, run, commit, get_settings, VIEW_ROLES, ROLE_LABEL

BASE_DIR = dbm.BASE_DIR


def load_secret():
    env = os.environ.get("SECRET_KEY")
    if env:
        return env
    path = os.path.join(dbm.DATA_DIR, "secret.key")
    os.makedirs(dbm.DATA_DIR, exist_ok=True)
    if not os.path.exists(path):
        with open(path, "w") as f:
            f.write(secrets.token_hex(32))
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass
    with open(path) as f:
        return f.read().strip()


app = Flask(__name__, static_folder="static", template_folder="templates")
app.config.update(
    SECRET_KEY=load_secret(),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=bool(os.environ.get("PYTHONANYWHERE_DOMAIN")) or os.environ.get("COOKIE_SECURE") == "1",
    PERMANENT_SESSION_LIFETIME=timedelta(days=14),
    MAX_CONTENT_LENGTH=8 * 1024 * 1024,
    JSON_AS_ASCII=False,
)
dbm.init_db()
app.teardown_appcontext(H.close_db)

from routes_ops import bp as ops_bp          # noqa: E402
from routes_biz import bp as biz_bp          # noqa: E402
from routes_public import bp as public_bp    # noqa: E402

app.register_blueprint(ops_bp)
app.register_blueprint(biz_bp)
app.register_blueprint(public_bp)

PAGES = ["live", "kitchen", "tables", "notices", "orders", "bookings", "cash", "menu", "stock", "accounts", "staff",
         "team", "branches", "guests", "ratings", "website", "settings", "offline", "video"]
_fails = {}


# ------------------------------------------------------------------ hooks
@app.before_request
def before():
    g.user = None
    uid = session.get("uid")
    if uid:
        u = row("SELECT * FROM users WHERE id=? AND active=1", (uid,))
        if u:
            g.user = u
            if u["role"] != "owner":
                session["branch_id"] = u["branch_id"] or 1
            elif not session.get("branch_id") or not row("SELECT 1 FROM branches WHERE id=?", (session.get("branch_id"),)):
                session["branch_id"] = 1
        else:
            session.clear()
    if "csrf" not in session:
        session["csrf"] = secrets.token_urlsafe(24)
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        sent = request.headers.get("X-CSRF-Token") or request.form.get("csrf_token") or ""
        if not secrets.compare_digest(str(sent), session["csrf"]):
            return H.api_error("Your page expired — please refresh and try again", 400)
        op = request.headers.get("X-Op-Id")
        if op and request.path.startswith("/api/"):
            if row("SELECT 1 FROM processed_ops WHERE op_id=?", (op[:64],)):
                return jsonify({"ok": True, "duplicate": True})


@app.after_request
def after(resp):
    if request.method not in ("GET", "HEAD", "OPTIONS") and resp.status_code < 400:
        op = request.headers.get("X-Op-Id")
        if op and request.path.startswith("/api/"):
            try:
                run("INSERT OR IGNORE INTO processed_ops(op_id,created_at) VALUES(?,?)", (op[:64], H.now()))
                commit()
            except Exception:
                pass
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "SAMEORIGIN"
    resp.headers["Referrer-Policy"] = "same-origin"
    if request.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"
    resp.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; "
        "media-src 'self' data: blob:; connect-src 'self'; frame-src 'self' about:; object-src 'none'; base-uri 'self'; form-action 'self'")
    return resp


@app.errorhandler(413)
def too_big(_e):
    return H.api_error("That file is too large (max 8 MB)", 413)


@app.errorhandler(404)
def nf(e):
    if request.path.startswith("/api/"):
        return H.api_error("Not found", 404)
    return render_template("error.html", code=404, msg="Page not found"), 404


@app.errorhandler(500)
def err500(e):
    if request.path.startswith("/api/"):
        return H.api_error("Something went wrong on the server", 500)
    return render_template("error.html", code=500, msg="Something went wrong"), 500


@app.context_processor
def inject():
    return {"csrf_token": session.get("csrf", ""), "user": getattr(g, "user", None)}


# ------------------------------------------------------------------ auth
def first_allowed(u):
    for p in ("live", "kitchen", "tables", "notices", "staff"):
        if u["role"] in VIEW_ROLES[p]:
            return p
    return "notices"


@app.route("/login", methods=["GET", "POST"])
def login():
    s = get_settings(1)
    if request.method == "POST":
        ip = request.headers.get("X-Forwarded-For", request.remote_addr or "?").split(",")[0].strip()
        rec = _fails.get(ip, (0, 0))
        if rec[0] >= 8 and time.time() - rec[1] < 300:
            return render_template("login.html", error="Too many tries. Wait 5 minutes.", name=s["name"], logo=s["logo"]), 429
        em = (request.form.get("email") or "").strip().lower()
        pw = request.form.get("password") or ""
        u = row("SELECT * FROM users WHERE email=? AND active=1", (em,))
        if u and check_password_hash(u["password_hash"], pw):
            _fails.pop(ip, None)
            session.clear()
            session["uid"] = u["id"]
            session["csrf"] = secrets.token_urlsafe(24)
            session["branch_id"] = u["branch_id"] or 1
            session.permanent = True
            return redirect("/" + first_allowed(u))
        _fails[ip] = (rec[0] + 1, time.time())
        return render_template("login.html", error="Wrong login ID or password", name=s["name"], logo=s["logo"], email=em), 401
    if g.user:
        return redirect("/" + first_allowed(g.user))
    return render_template("login.html", error="", name=s["name"], logo=s["logo"], email="")


@app.route("/logout", methods=["GET", "POST"])
def logout():
    session.clear()
    return redirect("/login")


# ------------------------------------------------------------------ dashboard pages
@app.route("/")
def index():
    host = (request.host or "").split(":")[0].lower()
    if host:
        b = row("SELECT slug FROM branches WHERE custom_domain=?", (host,))
        if b:
            return book_page(b["slug"])
    if not g.user:
        return redirect("/login")
    return redirect("/" + first_allowed(g.user))


def shell(view):
    if not g.user:
        return redirect("/login")
    if g.user["role"] not in VIEW_ROLES[view]:
        return redirect("/" + first_allowed(g.user))
    return render_template("base.html", view=view, pages=PAGES)


def make_view(v):
    def f():
        return shell(v)
    f.__name__ = "page_" + v
    return f


for _v in PAGES:
    app.add_url_rule("/" + _v, "page_" + _v, make_view(_v))


# ------------------------------------------------------------------ customer menu book
def book_page(slug=None, token=None):
    b = t = None
    if token:
        t = row("SELECT * FROM dtables WHERE token=?", (token[:20],))
        if t:
            b = row("SELECT * FROM branches WHERE id=?", (t["branch_id"],))
    elif slug:
        b = row("SELECT * FROM branches WHERE slug=?", (slug[:60],))
    if not b:
        abort(404)
    s = get_settings(b["id"])
    return render_template("menu_book.html", slug=b["slug"], token=token or "", name=s["name"], logo=s["logo"],
                           view_only=(request.args.get("view") == "1" and not token), color=s["cover_color"])


@app.route("/s/<slug>")
def public_menu(slug):
    return book_page(slug=slug)


@app.route("/t/<token>")
def table_menu(token):
    return book_page(token=token)


# ------------------------------------------------------------------ PWA bits
@app.route("/sw.js")
def sw():
    r = send_from_directory(os.path.join(BASE_DIR, "static"), "sw.js", mimetype="application/javascript")
    r.headers["Service-Worker-Allowed"] = "/"
    r.headers["Cache-Control"] = "no-cache"
    return r


@app.route("/manifest.json")
def manifest():
    s = get_settings(1)
    return jsonify({
        "name": s["name"], "short_name": s["name"][:12], "start_url": "/live", "display": "standalone",
        "background_color": "#FAF7F2", "theme_color": "#E25329",
        "icons": [{"src": "/static/icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any"}],
    })


@app.route("/healthz")
def healthz():
    return "ok"


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "5000")), debug=False)
