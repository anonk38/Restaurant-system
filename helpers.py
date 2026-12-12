"""Shared helpers: DB access, settings, auth decorators, billing math, stock."""
import math
import os
import re
import secrets
from datetime import datetime, timedelta
from functools import wraps

from flask import abort, g, jsonify, request, session

import db as dbm
from db import DEFAULT_SETTINGS, ts

# ---------------------------------------------------------------- roles
ROLES = ("owner", "manager", "waiter", "kitchen")
ROLE_LABEL = {"owner": "Owner", "manager": "Manager", "waiter": "Waiter / cashier", "kitchen": "Kitchen (chef)"}

ALL = {"owner", "manager", "waiter", "kitchen"}
VIEW_ROLES = {
    "live": {"owner", "manager", "waiter"},
    "kitchen": {"owner", "manager", "kitchen"},
    "tables": {"owner", "manager", "waiter"},
    "notices": {"owner", "manager", "waiter", "kitchen"},
    "orders": {"owner", "manager", "waiter"},
    "bookings": {"owner", "manager", "waiter"},
    "cash": {"owner", "manager"},
    "menu": {"owner", "manager"},
    "stock": {"owner", "manager"},
    "accounts": {"owner"},
    "staff": ALL,
    "team": {"owner"},
    "branches": {"owner"},
    "guests": {"owner", "manager"},
    "ratings": {"owner", "manager"},
    "website": {"owner", "manager"},
    "settings": {"owner", "manager"},
    "offline": ALL,
    "video": ALL,
}


# ---------------------------------------------------------------- db
def get_db():
    if "db" not in g:
        g.db = dbm.connect()
    return g.db


def close_db(_exc=None):
    d = g.pop("db", None)
    if d is not None:
        d.close()


def rows(sql, args=()):
    return [dict(r) for r in get_db().execute(sql, args).fetchall()]


def row(sql, args=()):
    r = get_db().execute(sql, args).fetchone()
    return dict(r) if r else None


def run(sql, args=()):
    cur = get_db().execute(sql, args)
    return cur.lastrowid


def commit():
    get_db().commit()


# ---------------------------------------------------------------- time
def now_dt():
    """Server 'now' in local business time; honours a sane client timestamp
    (used when an offline action is replayed so real times are kept)."""
    base = dbm.now_local()
    cts = request.headers.get("X-Client-Ts") if request else None
    if cts:
        try:
            c = datetime.utcfromtimestamp(int(cts) / 1000.0) + timedelta(minutes=dbm.TZ_OFFSET_MIN)
            if base - timedelta(days=3) <= c <= base + timedelta(minutes=5):
                return c
        except Exception:
            pass
    return base


def now():
    return ts(now_dt())


def today():
    return now_dt().strftime("%Y-%m-%d")


# ---------------------------------------------------------------- numbers
def num(v, default=0.0):
    try:
        if v is None or v == "":
            return default
        f = float(v)
        if math.isnan(f) or math.isinf(f):
            return default
        return f
    except (TypeError, ValueError):
        return default


def money(v):
    return round(num(v), 2)


def intval(v, default=0):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return default


def clean(s, n=300):
    return (s or "").strip()[:n] if isinstance(s, str) else ("" if s is None else str(s)[:n])


# ---------------------------------------------------------------- auth
def branch_id():
    return session.get("branch_id") or 1


def current_user():
    return getattr(g, "user", None)


def api_error(msg, code=400):
    r = jsonify({"ok": False, "error": msg})
    r.status_code = code
    return r


def login_required(f):
    @wraps(f)
    def w(*a, **k):
        if not current_user():
            return api_error("Please sign in again", 401)
        return f(*a, **k)
    return w


def roles(*allowed):
    allowed = set(allowed)

    def deco(f):
        @wraps(f)
        def w(*a, **k):
            u = current_user()
            if not u:
                return api_error("Please sign in again", 401)
            if u["role"] not in allowed:
                return api_error("You do not have permission for this", 403)
            return f(*a, **k)
        return w
    return deco


def can_view(view):
    u = current_user()
    return bool(u and u["role"] in VIEW_ROLES.get(view, set()))


# ---------------------------------------------------------------- settings
def get_settings(bid=None):
    bid = bid or branch_id()
    s = dict(DEFAULT_SETTINGS)
    for r in rows("SELECT key,value FROM settings WHERE branch_id=?", (bid,)):
        s[r["key"]] = r["value"]
    return s


def set_setting(key, value, bid=None):
    bid = bid or branch_id()
    run(
        "INSERT INTO settings(branch_id,key,value) VALUES(?,?,?) "
        "ON CONFLICT(branch_id,key) DO UPDATE SET value=excluded.value",
        (bid, key, "" if value is None else str(value)),
    )


# ---------------------------------------------------------------- notify
def notify(kind, title, body="", ref_type="", ref_id=0, bid=None):
    run(
        "INSERT INTO notifications(branch_id,kind,title,body,ref_type,ref_id,seen,created_at) VALUES(?,?,?,?,?,?,0,?)",
        (bid or branch_id(), kind, title, body, ref_type, ref_id, now()),
    )


# ---------------------------------------------------------------- happy hour
def active_happy(bid=None, when=None):
    bid = bid or branch_id()
    when = when or now_dt()
    hhmm = when.strftime("%H:%M")
    dow = (when.weekday() + 1) % 7  # Sun=0
    out = []
    for h in rows("SELECT * FROM happy_hours WHERE branch_id=?", (bid,)):
        days = [d for d in (h["days"] or "").split(",") if d != ""]
        if days and str(dow) not in days:
            continue
        s, e = h["start"] or "00:00", h["end"] or "23:59"
        ok = (s <= hhmm < e) if s <= e else (hhmm >= s or hhmm < e)
        if ok:
            out.append({
                "id": h["id"], "name": h["name"], "discount": h["discount"],
                "sections": [int(x) for x in (h["sections"] or "").split(",") if x.strip().isdigit()],
            })
    return out


def eff_price(dish, happy):
    """Return (effective_price, original_price) for a dish row."""
    p = num(dish["price"])
    best = 0
    for h in happy:
        if not h["sections"] or dish.get("section_id") in h["sections"]:
            best = max(best, num(h["discount"]))
    if best > 0:
        return round(p * (1 - best / 100.0), 2), p
    return p, p


# ---------------------------------------------------------------- billing
def calc_totals(subtotal, discount=0, coupon=0, points=0, delivery=0, svc_pct=0, vat_pct=0):
    """Subtotal -> discount -> coupon -> points -> service -> VAT -> +delivery."""
    subtotal = money(subtotal)
    d = min(max(money(discount), 0), subtotal)
    c = min(max(money(coupon), 0), max(subtotal - d, 0))
    p = min(max(money(points), 0), max(subtotal - d - c, 0))
    after = round(max(subtotal - d - c - p, 0), 2)
    service = round(after * num(svc_pct) / 100.0, 2)
    vat = round((after + service) * num(vat_pct) / 100.0, 2)
    total = round(after + service + vat + money(delivery), 2)
    return {"subtotal": subtotal, "discount": d, "coupon": c, "points": p, "after": after,
            "service": service, "vat": vat, "delivery": money(delivery), "total": total}


def coupon_value(code, base):
    """Validate coupon. Returns (coupon_row|None, amount, error)."""
    code = clean(code, 40).upper()
    if not code:
        return None, 0, ""
    c = row("SELECT * FROM coupons WHERE UPPER(code)=?", (code,))
    if not c or not c["active"]:
        return None, 0, "Coupon not valid"
    if c["expires"] and c["expires"] < today():
        return None, 0, "Coupon has expired"
    if base < num(c["min_bill"]):
        return None, 0, "Minimum bill Tk %g for this coupon" % num(c["min_bill"])
    amt = base * num(c["value"]) / 100.0 if c["type"] == "pct" else num(c["value"])
    return c, round(min(amt, base), 2), ""


def recalc_order(oid):
    """Refresh stored subtotal/total estimate (no discounts) for open orders."""
    o = row("SELECT * FROM orders WHERE id=?", (oid,))
    if not o:
        return
    sub = row("SELECT COALESCE(SUM(price*qty),0) s FROM order_items WHERE order_id=?", (oid,))["s"]
    if o["pay_status"] in ("paid", "due"):
        return
    s = get_settings(o["branch_id"])
    t = calc_totals(sub, 0, 0, 0, o["delivery_charge"], s["service_pct"], s["vat_pct"])
    run("UPDATE orders SET subtotal=?,service=?,vat=?,total=?,discount=0,coupon_amt=0,points_amt=0 WHERE id=?",
        (t["subtotal"], t["service"], t["vat"], t["total"], oid))


# ---------------------------------------------------------------- stock
def recipe_cost(dish_id):
    r = row(
        "SELECT COALESCE(SUM(r.qty*i.cost),0) c, COUNT(*) n FROM recipes r "
        "JOIN ingredients i ON i.id=r.ingredient_id WHERE r.dish_id=?", (dish_id,))
    return round(r["c"], 2) if r and r["n"] else None


def refresh_dish_costs(bid=None):
    for d in rows("SELECT id FROM dishes WHERE branch_id=?", (bid or branch_id(),)):
        c = recipe_cost(d["id"])
        if c is not None:
            run("UPDATE dishes SET cost=? WHERE id=?", (c, d["id"]))


def deduct_items(oid):
    """Deduct recipe ingredients for items not yet deducted. Warns when low."""
    o = row("SELECT id,branch_id,ticket_no FROM orders WHERE id=?", (oid,))
    if not o:
        return
    for it in rows("SELECT * FROM order_items WHERE order_id=? AND stock_done=0", (oid,)):
        for rc in rows("SELECT * FROM recipes WHERE dish_id=?", (it["dish_id"],)):
            ing = row("SELECT * FROM ingredients WHERE id=?", (rc["ingredient_id"],))
            if not ing:
                continue
            used = round(rc["qty"] * it["qty"], 4)
            before = ing["stock"]
            after = round(before - used, 4)
            run("UPDATE ingredients SET stock=? WHERE id=?", (after, ing["id"]))
            run("INSERT INTO stock_log(branch_id,ingredient_id,kind,delta,note,order_id,created_at) VALUES(?,?,?,?,?,?,?)",
                (o["branch_id"], ing["id"], "used", -used, "Order #%s · %s" % (o["ticket_no"], it["name"]), oid, now()))
            if ing["low"] and before > ing["low"] and after <= ing["low"]:
                notify("stock", "Low stock: " + ing["name"],
                       "%g %s left (alert level %g)" % (after, ing["unit"], ing["low"]),
                       "ingredient", ing["id"], o["branch_id"])
        run("UPDATE order_items SET stock_done=1 WHERE id=?", (it["id"],))


# ---------------------------------------------------------------- orders
def order_ref(ref):
    """Order by numeric id or 'u:<client_uuid>' (offline-created)."""
    ref = str(ref)
    if ref.startswith("u:"):
        o = row("SELECT * FROM orders WHERE client_uuid=? AND branch_id=?", (ref[2:], branch_id()))
    elif ref.isdigit():
        o = row("SELECT * FROM orders WHERE id=? AND branch_id=?", (int(ref), branch_id()))
    else:
        o = None
    return o


def order_full(o):
    items = rows("SELECT * FROM order_items WHERE order_id=? ORDER BY id", (o["id"],))
    tbl = row("SELECT id,name FROM dtables WHERE id=?", (o["table_id"],)) if o["table_id"] else None
    o = dict(o)
    o["items"] = items
    o["table_name"] = tbl["name"] if tbl else ""
    o["merged"] = [m["ticket_no"] for m in rows("SELECT ticket_no FROM orders WHERE merged_into=?", (o["id"],))]
    return o


def next_ticket(bid):
    r = row("SELECT COALESCE(MAX(ticket_no),0) m FROM orders WHERE branch_id=? AND ticket_no<9000 AND substr(created_at,1,10)=?",
            (bid, today()))
    return (r["m"] or 0) + 1


def upsert_guest(mobile, name=""):
    mobile = re.sub(r"[^0-9+]", "", mobile or "")[:16]
    if len(mobile) < 6:
        return None
    g_ = row("SELECT * FROM guests WHERE mobile=?", (mobile,))
    if g_:
        if name and not g_["name"]:
            run("UPDATE guests SET name=? WHERE id=?", (name, g_["id"]))
        return mobile
    run("INSERT INTO guests(mobile,name,visits,spent,points,created_at) VALUES(?,?,?,?,?,?)",
        (mobile, name, 0, 0, 0, now()))
    return mobile


def image_ok(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ("png", "jpg", "jpeg", "webp", "gif")


def save_upload(file):
    if not file or not file.filename:
        return None
    if not image_ok(file.filename):
        return None
    head = file.stream.read(12)
    file.stream.seek(0)
    sig_ok = (head[:8] == b"\x89PNG\r\n\x1a\n" or head[:3] == b"\xff\xd8\xff" or head[:6] in (b"GIF87a", b"GIF89a")
              or (head[:4] == b"RIFF" and head[8:12] == b"WEBP"))
    if not sig_ok:
        return None
    ext = file.filename.rsplit(".", 1)[1].lower()
    name = secrets.token_hex(8) + "." + ext
    os.makedirs(dbm.UPLOAD_DIR, exist_ok=True)
    file.save(os.path.join(dbm.UPLOAD_DIR, name))
    return "/static/uploads/" + name


def csv_response(filename, header, data_rows):
    import csv
    import io
    from flask import Response
    buf = io.StringIO()
    buf.write("﻿")
    w = csv.writer(buf)
    w.writerow(header)
    for r in data_rows:
        w.writerow(["'" + c if isinstance(c, str) and c[:1] in "=+-@" and c else c for c in r])
    return Response(buf.getvalue(), mimetype="text/csv; charset=utf-8",
                    headers={"Content-Disposition": "attachment; filename=" + filename})
