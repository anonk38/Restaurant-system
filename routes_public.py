"""Guest-facing endpoints: QR table ordering, online ordering, call waiter, ratings, booking."""
import re
import time
from collections import defaultdict, deque
from datetime import datetime

from flask import Blueprint, jsonify, request

from helpers import *  # noqa
import helpers as H
from routes_ops import create_order, dishes_payload, valid_date

bp = Blueprint("public", __name__, url_prefix="/api/public")

_hits = defaultdict(lambda: deque(maxlen=60))


def throttle(key, limit, window=600):
    ip = request.headers.get("X-Forwarded-For", request.remote_addr or "?").split(",")[0].strip()
    q = _hits[(key, ip)]
    t = time.time()
    while q and q[0] < t - window:
        q.popleft()
    if len(q) >= limit:
        return True
    q.append(t)
    return False


def resolve():
    """Return (branch_row, table_row|None) from ?slug= / ?token= in args or json."""
    d = request.get_json(silent=True) or {}
    token = request.args.get("token") or d.get("token")
    slug = request.args.get("slug") or d.get("slug")
    if token:
        t = row("SELECT * FROM dtables WHERE token=?", (str(token)[:20],))
        if not t:
            return None, None
        return row("SELECT * FROM branches WHERE id=?", (t["branch_id"],)), t
    if slug:
        b = row("SELECT * FROM branches WHERE slug=?", (str(slug)[:60],))
        return b, None
    return None, None


@bp.get("/menu")
def menu():
    b, t = resolve()
    if not b:
        return api_error("Menu not found", 404)
    s = get_settings(b["id"])
    from routes_ops import ACTIVE
    secs = rows("SELECT id,name,name_bn FROM sections WHERE branch_id=? ORDER BY sort,id", (b["id"],))
    dishes = [{k: d[k] for k in ("id", "section_id", "name", "name_bn", "description", "description_bn", "image", "available",
                                 "eff_price", "old_price")} for d in dishes_payload(b["id"])]
    mode = "table" if t else "online"
    return jsonify({
        "ok": True, "mode": mode,
        "restaurant": {k: s[k] for k in ("name", "intro", "logo", "cover_color", "cover_image", "about", "cuisine", "hours",
                                         "phone", "address", "book_style")},
        "table": {"id": t["id"], "name": t["name"]} if t else None,
        "flags": {
            "orders": (s["qr_orders"] == "1") if t else (s["online_orders"] == "1"),
            "delivers": s["delivers"] == "1", "delivery_charge": num(s["delivery_charge"]), "min_online": num(s["min_online"]),
            "bookings": s["bookings_on"] == "1", "pay_bkash": s["pay_bkash"], "pay_nagad": s["pay_nagad"], "pay_bank": s["pay_bank"],
            "whatsapp": s["phone"] if s["whatsapp_on"] == "1" else "",
        },
        "sections": secs, "dishes": dishes,
    })


@bp.post("/coupon")
def coupon():
    d = request.get_json(silent=True) or {}
    if throttle("coupon", 20):
        return api_error("Too many tries", 429)
    c, amt, err = coupon_value(d.get("code"), money(d.get("base")))
    if err:
        return api_error(err)
    return jsonify({"ok": True, "amount": amt, "code": c["code"]})


@bp.post("/order")
def place_order():
    b, t = resolve()
    if not b:
        return api_error("Menu not found", 404)
    if throttle("order", 12):
        return api_error("Too many orders from this phone — please ask the waiter", 429)
    d = request.get_json(silent=True) or {}
    s = get_settings(b["id"])
    if t:
        if s["qr_orders"] != "1":
            return api_error("Ordering from the table is switched off — please call the waiter")
        d["type"], d["table_id"], d["source"], channel = "dine", t["id"], "qr", "qr"
    else:
        if s["online_orders"] != "1":
            return api_error("Online ordering is closed right now")
        channel = "online"
        d["source"] = "online"
        if d.get("type") not in ("parcel", "delivery"):
            d["type"] = "parcel"
        if d["type"] == "delivery" and s["delivers"] != "1":
            return api_error("We don't deliver right now — choose pick-up")
        if not clean(d.get("guest_name"), 60) or len(re.sub(r"\D", "", d.get("guest_mobile") or "")) < 6:
            return api_error("Please enter your name and mobile number")
        if d["type"] == "delivery" and not clean(d.get("address")):
            return api_error("Please enter the delivery address")
    d.pop("delivery_charge", None)
    d["client_uuid"] = clean(d.get("client_uuid"), 64) or None
    oid, err = create_order(b["id"], d, channel, "guest")
    if err:
        return api_error(err)
    o = row("SELECT * FROM orders WHERE id=?", (oid,))
    if not t:
        sub = o["subtotal"]
        if sub < num(s["min_online"]):
            run("DELETE FROM order_items WHERE order_id=?", (oid,))
            run("DELETE FROM notifications WHERE ref_type='order' AND ref_id=?", (oid,))
            run("DELETE FROM orders WHERE id=?", (oid,))
            commit()
            return api_error("Minimum order is Tk %g" % num(s["min_online"]))
    code = clean(d.get("coupon"), 30)
    if code:
        c, amt, e = coupon_value(code, o["subtotal"])
        if c:
            run("UPDATE orders SET coupon_code=? WHERE id=?", (c["code"], oid))
    commit()
    return jsonify({"ok": True, "public_id": o["public_id"], "ticket_no": o["ticket_no"], "total": o["total"]})


@bp.get("/order/<pid>")
def order_status(pid):
    o = row("SELECT * FROM orders WHERE public_id=?", (pid[:20],))
    if not o:
        return api_error("Order not found", 404)
    items = rows("SELECT name,name_bn,qty,price FROM order_items WHERE order_id=?", (o["id"],))
    stage = "sent"
    if o["pay_status"] in ("paid", "due"):
        stage = "paid"
    elif o["status"] == "cancelled":
        stage = "cancelled"
    elif o["status"] in ("ready", "served"):
        stage = "ready"
    elif o["status"] == "cooking":
        stage = "cooking"
    return jsonify({"ok": True, "stage": stage, "ticket_no": o["ticket_no"], "total": o["total"], "items": items,
                    "rated": bool(o["rated"]), "type": o["type"]})


@bp.post("/call")
def call():
    b, t = resolve()
    if not t:
        return api_error("Scan the QR on your table to call the waiter", 400)
    if throttle("call", 15):
        return api_error("Please wait a moment — the waiter has been told", 429)
    d = request.get_json(silent=True) or {}
    kind = "bill" if d.get("kind") == "bill" else "waiter"
    col = "call_bill" if kind == "bill" else "call_waiter"
    if not t[col]:
        run("UPDATE dtables SET %s=1 WHERE id=?" % col, (t["id"],))
        notify("bill_request" if kind == "bill" else "waiter_call",
               ("Bill requested · Table " if kind == "bill" else "Waiter called · Table ") + t["name"], "", "table", t["id"], b["id"])
    commit()
    return jsonify({"ok": True})


@bp.post("/rate")
def rate():
    d = request.get_json(silent=True) or {}
    o = row("SELECT * FROM orders WHERE public_id=?", (clean(d.get("public_id"), 20),))
    if not o or o["pay_status"] not in ("paid", "due") or o["rated"]:
        return api_error("Thanks! This order can't be rated again")
    dish, serv = max(1, min(intval(d.get("dishes")), 5)), max(1, min(intval(d.get("service")), 5))
    run("INSERT INTO ratings(branch_id,order_id,dishes,service,comment,created_at) VALUES(?,?,?,?,?,?)",
        (o["branch_id"], o["id"], dish, serv, clean(d.get("comment"), 300), now()))
    run("UPDATE orders SET rated=1 WHERE id=?", (o["id"],))
    if dish <= 2 or serv <= 2:
        notify("rating", "Low rating · order #%s" % o["ticket_no"], "Dishes %d★ · Service %d★ %s" % (dish, serv, clean(d.get("comment"), 120)),
               "order", o["id"], o["branch_id"])
    commit()
    return jsonify({"ok": True})


@bp.post("/booking")
def booking():
    b, _t = resolve()
    if not b:
        return api_error("Not found", 404)
    s = get_settings(b["id"])
    if s["bookings_on"] != "1":
        return api_error("Online booking is off — please call us")
    if throttle("booking", 6):
        return api_error("Too many requests", 429)
    d = request.get_json(silent=True) or {}
    nm, ph = clean(d.get("name"), 60), clean(d.get("phone"), 20)
    if not nm or len(re.sub(r"\D", "", ph)) < 6 or not valid_date(d.get("date", "")):
        return api_error("Please enter your name, phone and date")
    if d["date"] < today():
        return api_error("Choose today or a later date")
    bk = run("INSERT INTO bookings(branch_id,name,phone,email,date,time,party,notes,status,source,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
             (b["id"], nm, ph, clean(d.get("email"), 80), d["date"], clean(d.get("time"), 5) or "19:00",
              max(1, min(intval(d.get("party"), 2), 200)), clean(d.get("notes"), 250), "pending", "online", now()))
    notify("booking", "Table request · %s" % nm, "%s %s · %s guests" % (d["date"], clean(d.get("time"), 5), intval(d.get("party"), 2)),
           "booking", bk, b["id"])
    commit()
    return jsonify({"ok": True})
