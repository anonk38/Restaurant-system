"""Daily work: bootstrap, live floor, orders, kitchen, tables, notices, bookings, cash."""
import math
import re
from datetime import datetime, timedelta

from flask import Blueprint, jsonify, request, session

from helpers import *  # noqa
import helpers as H

bp = Blueprint("ops", __name__, url_prefix="/api")

SOURCES = ("counter", "phone", "foodpanda", "pathao", "app", "qr", "online")
ACTIVE = "o.pay_status='open' AND o.status!='cancelled' AND o.merged_into IS NULL"


# ================================================================ bootstrap
def dishes_payload(bid, include_hidden=True):
    happy = active_happy(bid)
    out = []
    for d in rows("SELECT * FROM dishes WHERE branch_id=? ORDER BY sort,id", (bid,)):
        p, old = eff_price(d, happy)
        d["eff_price"] = p
        d["old_price"] = old if p != old else None
        out.append(d)
    return out


@bp.get("/bootstrap")
@login_required
def bootstrap():
    bid = branch_id()
    u = current_user()
    s = get_settings(bid)
    br = row("SELECT * FROM branches WHERE id=?", (bid,))
    branches = rows("SELECT id,name,slug FROM branches ORDER BY id") if u["role"] == "owner" else [br and {"id": br["id"], "name": br["name"], "slug": br["slug"]}]
    unread = row("SELECT COUNT(*) c FROM notifications WHERE branch_id=? AND seen=0", (bid,))["c"]
    return jsonify({
        "ok": True,
        "user": {"id": u["id"], "name": u["name"], "email": u["email"], "role": u["role"]},
        "branch": br,
        "branches": branches,
        "settings": {k: v for k, v in s.items()},
        "tables": tables_payload(bid),
        "sections": rows("SELECT * FROM sections WHERE branch_id=? ORDER BY sort,id", (bid,)),
        "dishes": dishes_payload(bid),
        "unread": unread,
        "happy": active_happy(bid),
        "perms": {v: (u["role"] in r) for v, r in VIEW_ROLES.items()},
        "server_time": now(),
    })


@bp.get("/pulse")
@login_required
def pulse():
    bid = branch_id()
    for b in soon_bookings(bid, before=30, after=0):
        if b["status"] == "confirmed" and not row("SELECT 1 FROM notifications WHERE branch_id=? AND ref_type='booking_soon' AND ref_id=?", (bid, b["id"])):
            notify("booking", "Booking soon · %s at %s" % (b["name"], b["time"]),
                   "%d guests%s — keep the table ready" % (b["party"], (" · Table " + b["table_name"]) if b["table_name"] else " · no table assigned yet"),
                   "booking_soon", b["id"], bid)
            commit()
    r = row("SELECT COUNT(*) c FROM orders WHERE branch_id=? AND pay_status='open' AND status='new' AND merged_into IS NULL", (bid,))
    calls = row("SELECT COUNT(*) c FROM dtables WHERE branch_id=? AND (call_waiter=1 OR call_bill=1)", (bid,))["c"]
    unread = row("SELECT COUNT(*) c FROM notifications WHERE branch_id=? AND seen=0%s" %
                 (" AND kind IN ('new_order','cancelled')" if current_user()["role"] == "kitchen" else ""), (bid,))["c"]
    last = row("SELECT COALESCE(MAX(id),0) m FROM notifications WHERE branch_id=?", (bid,))["m"]
    return jsonify({"ok": True, "new_count": r["c"], "calls": calls, "unread": unread, "last_notice": last,
                    "qr_orders": get_settings(bid)["qr_orders"] == "1"})


# ================================================================ tables
def soon_bookings(bid, before=120, after=30):
    """Today's pending/confirmed bookings starting from `after` minutes ago up to `before` minutes ahead."""
    n = now_dt()
    td, lo, hi = n.strftime("%Y-%m-%d"), (n - timedelta(minutes=after)).strftime("%H:%M"), (n + timedelta(minutes=before)).strftime("%H:%M")
    if lo > hi:  # window crosses midnight: keep it simple, show the rest of today
        hi = "23:59"
    return rows("SELECT b.id,b.name,b.phone,b.time,b.party,b.status,b.table_id,t.name table_name FROM bookings b "
                "LEFT JOIN dtables t ON t.id=b.table_id WHERE b.branch_id=? AND b.date=? AND b.status IN ('pending','confirmed') "
                "AND b.time>=? AND b.time<=? ORDER BY b.time", (bid, td, lo, hi))


def table_clash(bid, table_id, date, hhmm, skip_id=0):
    """Another live booking for this table within 90 minutes of the given time?"""
    try:
        h, m = int(hhmm[:2]), int(hhmm[3:5])
    except Exception:
        return None
    mins = h * 60 + m
    for b in rows("SELECT id,name,time FROM bookings WHERE branch_id=? AND table_id=? AND date=? AND status IN ('pending','confirmed') AND id!=?",
                  (bid, table_id, date, skip_id)):
        try:
            bm = int(b["time"][:2]) * 60 + int(b["time"][3:5])
        except Exception:
            continue
        if abs(bm - mins) < 90:
            return b
    return None


def tables_payload(bid):
    out = []
    soon = soon_bookings(bid)
    open_orders = rows(
        "SELECT id,table_id,status,total,ticket_no FROM orders o WHERE branch_id=? AND " + ACTIVE + " AND table_id IS NOT NULL",
        (bid,))
    for t in rows("SELECT * FROM dtables WHERE branch_id=? ORDER BY sort,id", (bid,)):
        oo = [o for o in open_orders if o["table_id"] == t["id"]]
        if t["call_waiter"] or t["call_bill"]:
            state = "calling"
        elif oo:
            state = "unpaid" if all(o["status"] == "served" for o in oo) else "seated"
        else:
            state = "free"
        t["state"] = state
        t["unpaid"] = round(sum(o["total"] for o in oo), 2)
        t["orders"] = [o["id"] for o in oo]
        t["call_kind"] = "bill" if t["call_bill"] else ("waiter" if t["call_waiter"] else "")
        rv = [b for b in soon if b["table_id"] == t["id"]]
        t["resv"] = rv[0] if rv else None
        out.append(t)
    return out


@bp.get("/tables")
@roles("owner", "manager", "waiter")
def tables_list():
    return jsonify({"ok": True, "tables": tables_payload(branch_id())})


@bp.post("/tables")
@roles("owner", "manager")
def tables_add():
    d = request.get_json(silent=True) or {}
    bid = branch_id()
    seats = max(1, min(intval(d.get("seats"), 4), 99))
    names = []
    if d.get("bulk"):
        n = max(1, min(intval(d.get("count"), 1), 100))
        start = row("SELECT COUNT(*) c FROM dtables WHERE branch_id=?", (bid,))["c"]
        existing = {t["name"] for t in rows("SELECT name FROM dtables WHERE branch_id=?", (bid,))}
        i = start + 1
        while len(names) < n:
            if str(i) not in existing:
                names.append(str(i))
            i += 1
    else:
        nm = clean(d.get("name"), 30)
        if not nm:
            return api_error("Enter a table number or name")
        if row("SELECT 1 FROM dtables WHERE branch_id=? AND name=?", (bid, nm)):
            return api_error("A table with this name already exists")
        names = [nm]
    mx = row("SELECT COALESCE(MAX(sort),0) m FROM dtables WHERE branch_id=?", (bid,))["m"]
    for i, nm in enumerate(names, 1):
        run("INSERT INTO dtables(branch_id,name,seats,token,sort) VALUES(?,?,?,?,?)",
            (bid, nm, seats, new_token_unique(), mx + i))
    commit()
    return jsonify({"ok": True, "tables": tables_payload(bid)})


def new_token_unique():
    import db as dbm
    while True:
        t = dbm.new_token()
        if not row("SELECT 1 FROM dtables WHERE token=?", (t,)):
            return t


@bp.put("/tables/<int:tid>")
@roles("owner", "manager")
def tables_edit(tid):
    d = request.get_json(silent=True) or {}
    t = row("SELECT * FROM dtables WHERE id=? AND branch_id=?", (tid, branch_id()))
    if not t:
        return api_error("Table not found", 404)
    nm = clean(d.get("name"), 30) or t["name"]
    if row("SELECT 1 FROM dtables WHERE branch_id=? AND name=? AND id!=?", (branch_id(), nm, tid)):
        return api_error("A table with this name already exists")
    run("UPDATE dtables SET name=?, seats=? WHERE id=?", (nm, max(1, intval(d.get("seats"), t["seats"])), tid))
    commit()
    return jsonify({"ok": True, "tables": tables_payload(branch_id())})


@bp.delete("/tables/<int:tid>")
@roles("owner", "manager")
def tables_del(tid):
    t = row("SELECT * FROM dtables WHERE id=? AND branch_id=?", (tid, branch_id()))
    if not t:
        return api_error("Table not found", 404)
    if row("SELECT 1 FROM orders o WHERE table_id=? AND " + ACTIVE, (tid,)):
        return api_error("This table has an open order — settle it first")
    run("DELETE FROM dtables WHERE id=?", (tid,))
    commit()
    return jsonify({"ok": True, "tables": tables_payload(branch_id())})


@bp.post("/tables/<int:tid>/dismiss")
@roles("owner", "manager", "waiter")
def tables_dismiss(tid):
    run("UPDATE dtables SET call_waiter=0, call_bill=0 WHERE id=? AND branch_id=?", (tid, branch_id()))
    run("UPDATE notifications SET seen=1 WHERE branch_id=? AND ref_type='table' AND ref_id=? AND kind IN ('waiter_call','bill_request')",
        (branch_id(), tid))
    commit()
    return jsonify({"ok": True})


# ================================================================ orders
def create_order(bid, d, channel, created_by=""):
    """Create an order. Idempotent on client_uuid. Returns (order_id, error)."""
    uuid = clean(d.get("client_uuid"), 64)
    if uuid:
        ex = row("SELECT id FROM orders WHERE client_uuid=?", (uuid,))
        if ex:
            return ex["id"], None
    typ = d.get("type") if d.get("type") in ("dine", "parcel", "delivery") else "dine"
    source = d.get("source") if d.get("source") in SOURCES else ("qr" if channel == "qr" else "counter")
    table_id = None
    if typ == "dine":
        t = row("SELECT id FROM dtables WHERE id=? AND branch_id=?", (intval(d.get("table_id")), bid))
        if not t:
            return None, "Choose a table"
        table_id = t["id"]
    items_in = d.get("items") or []
    if not isinstance(items_in, list) or not items_in:
        return None, "Choose at least one dish"
    if len(items_in) > 80:
        return None, "Too many items"
    happy = active_happy(bid)
    lines = []
    for it in items_in:
        dish = row("SELECT * FROM dishes WHERE id=? AND branch_id=?", (intval(it.get("dish_id")), bid))
        qty = max(1, min(intval(it.get("qty"), 1), 99))
        if not dish:
            return None, "A dish is no longer on the menu"
        if not dish["available"]:
            return None, "%s is sold out" % dish["name"]
        p, old = eff_price(dish, happy)
        lines.append((dish, qty, p, old))
    s = get_settings(bid)
    delivery = max(0, money(d.get("delivery_charge"))) if typ == "delivery" else 0
    mobile = upsert_guest(clean(d.get("guest_mobile"), 20), clean(d.get("guest_name"), 60)) or ""
    if channel == "online" and typ == "delivery":
        delivery = money(s["delivery_charge"])
    dev = max(0, min(intval(d.get("device_no")), 9))
    ticket = intval(d.get("ticket_no")) if (intval(d.get("ticket_no")) >= 9000 and dev) else next_ticket(bid)
    if row("SELECT 1 FROM orders WHERE branch_id=? AND ticket_no=? AND substr(created_at,1,10)=?", (bid, ticket, today())):
        ticket = next_ticket(bid) if ticket < 9000 else ticket + 1000
    pub = secrets_hex()
    oid = run(
        "INSERT INTO orders(branch_id,public_id,client_uuid,ticket_no,type,source,channel,table_id,guest_name,guest_mobile,"
        "address,delivery_charge,note,status,pay_status,device_no,created_at,created_by) "
        "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (bid, pub, uuid or None, ticket, typ, source, channel, table_id, clean(d.get("guest_name"), 60), mobile,
         clean(d.get("address"), 250), delivery, clean(d.get("note"), 300), "new", "open", dev, now(), created_by))
    for dish, qty, p, old in lines:
        run("INSERT INTO order_items(order_id,dish_id,name,name_bn,price,orig_price,qty,cost) VALUES(?,?,?,?,?,?,?,?)",
            (oid, dish["id"], dish["name"], dish["name_bn"], p, old, qty, recipe_cost(dish["id"]) or dish["cost"] or 0))
    recalc_order(oid)
    where = ""
    if table_id:
        where = "Table " + row("SELECT name FROM dtables WHERE id=?", (table_id,))["name"]
    else:
        where = "Delivery" if typ == "delivery" else "Parcel"
    notify("new_order", "New order #%s · %s" % (ticket, where),
           "%d dishes · %s" % (sum(l[1] for l in lines), {"qr": "QR menu", "online": "Online"}.get(channel, created_by or "Staff")),
           "order", oid, bid)
    return oid, None


def secrets_hex():
    import secrets
    return secrets.token_hex(8)


@bp.post("/orders")
@roles("owner", "manager", "waiter")
def orders_create():
    d = request.get_json(silent=True) or {}
    oid, err = create_order(branch_id(), d, "staff", current_user()["name"])
    if err:
        return api_error(err)
    commit()
    return jsonify({"ok": True, "order": order_full(row("SELECT * FROM orders WHERE id=?", (oid,)))})


def live_orders(bid):
    out = []
    for o in rows("SELECT * FROM orders o WHERE o.branch_id=? AND " + ACTIVE + " ORDER BY o.id DESC", (bid,)):
        out.append(order_full(o))
    return out


@bp.get("/live")
@roles("owner", "manager", "waiter")
def live():
    bid = branch_id()
    td = today()
    s = get_settings(bid)
    paid = row("SELECT COUNT(*) n, COALESCE(SUM(total),0) t FROM orders WHERE branch_id=? AND pay_status IN ('paid','due') "
               "AND merged_into IS NULL AND substr(paid_at,1,10)=?", (bid, td))
    orders = live_orders(bid)
    tables = tables_payload(bid)
    cook = row("SELECT AVG((julianday(ready_at)-julianday(created_at))*1440) a, COUNT(*) n FROM orders WHERE branch_id=? "
               "AND ready_at IS NOT NULL AND status!='cancelled' AND substr(created_at,1,10)=?", (bid, td))
    today_n = row("SELECT COUNT(*) n FROM orders WHERE branch_id=? AND status!='cancelled' AND merged_into IS NULL AND substr(created_at,1,10)=?",
                  (bid, td))["n"]
    kitchen = sum(1 for o in orders if o["status"] in ("new", "cooking"))
    return jsonify({
        "ok": True, "date": td, "qr_orders": s["qr_orders"] == "1",
        "kpi": {
            "sales": round(paid["t"], 2), "bills": paid["n"], "kitchen": kitchen,
            "tables_busy": sum(1 for t in tables if t["state"] != "free"), "tables_total": len(tables),
            "unpaid": round(sum(o["total"] for o in orders if o["table_id"]), 2),
            "avg_cook": round(cook["a"], 1) if cook["a"] else None, "orders_today": today_n,
        },
        "orders": orders, "tables": tables, "soon": soon_bookings(bid),
        "new_count": sum(1 for o in orders if o["status"] == "new"),
        "unread": row("SELECT COUNT(*) c FROM notifications WHERE branch_id=? AND seen=0", (bid,))["c"],
        "server_time": now(),
    })


@bp.post("/live/qr-toggle")
@roles("owner", "manager", "waiter")
def qr_toggle():
    d = request.get_json(silent=True) or {}
    set_setting("qr_orders", "1" if d.get("on") else "0")
    commit()
    return jsonify({"ok": True, "qr_orders": bool(d.get("on"))})


@bp.get("/orders/<ref>")
@roles("owner", "manager", "waiter", "kitchen")
def order_get(ref):
    o = order_ref(ref)
    if not o:
        return api_error("Order not found", 404)
    return jsonify({"ok": True, "order": order_full(o)})


@bp.post("/orders/<ref>/items")
@roles("owner", "manager", "waiter")
def order_add_items(ref):
    o = order_ref(ref)
    if not o:
        return api_error("Order not found", 404)
    if o["pay_status"] != "open" or o["status"] == "cancelled":
        return api_error("This order is closed")
    d = request.get_json(silent=True) or {}
    happy = active_happy(o["branch_id"])
    n = 0
    for it in (d.get("items") or [])[:80]:
        dish = row("SELECT * FROM dishes WHERE id=? AND branch_id=?", (intval(it.get("dish_id")), o["branch_id"]))
        qty = max(1, min(intval(it.get("qty"), 1), 99))
        if not dish or not dish["available"]:
            return api_error("A dish is sold out or gone")
        p, old = eff_price(dish, happy)
        ex = row("SELECT * FROM order_items WHERE order_id=? AND dish_id=? AND price=? AND done=0 AND stock_done=0",
                 (o["id"], dish["id"], p))
        if ex:
            run("UPDATE order_items SET qty=qty+? WHERE id=?", (qty, ex["id"]))
        else:
            run("INSERT INTO order_items(order_id,dish_id,name,name_bn,price,orig_price,qty,cost) VALUES(?,?,?,?,?,?,?,?)",
                (o["id"], dish["id"], dish["name"], dish["name_bn"], p, old, qty, recipe_cost(dish["id"]) or dish["cost"] or 0))
        n += qty
    if n and o["status"] in ("ready", "served"):
        run("UPDATE orders SET status='cooking', ready_at=NULL, served_at=NULL WHERE id=?", (o["id"],))
    if o["status"] == "cooking" or n and o["status"] in ("ready", "served"):
        deduct_items(o["id"])
    if n:
        notify("new_order", "More items · order #%s" % o["ticket_no"], "%d dish(es) added" % n, "order", o["id"], o["branch_id"])
    recalc_order(o["id"])
    commit()
    return jsonify({"ok": True, "order": order_full(row("SELECT * FROM orders WHERE id=?", (o["id"],)))})


@bp.post("/orders/<ref>/item")
@roles("owner", "manager", "waiter")
def order_item_qty(ref):
    o = order_ref(ref)
    d = request.get_json(silent=True) or {}
    if not o or o["pay_status"] != "open":
        return api_error("Order not open")
    it = row("SELECT * FROM order_items WHERE id=? AND order_id=?", (intval(d.get("item_id")), o["id"]))
    if not it:
        return api_error("Dish not found", 404)
    q = intval(d.get("qty"))
    if q <= 0:
        run("DELETE FROM order_items WHERE id=?", (it["id"],))
    else:
        run("UPDATE order_items SET qty=? WHERE id=?", (min(q, 99), it["id"]))
    if not row("SELECT 1 FROM order_items WHERE order_id=?", (o["id"],)):
        run("UPDATE orders SET status='cancelled', pay_status='cancelled' WHERE id=?", (o["id"],))
    recalc_order(o["id"])
    commit()
    return jsonify({"ok": True, "order": order_full(row("SELECT * FROM orders WHERE id=?", (o["id"],)))})


@bp.post("/orders/<ref>/done")
@roles("owner", "manager", "kitchen")
def order_item_done(ref):
    o = order_ref(ref)
    d = request.get_json(silent=True) or {}
    if not o:
        return api_error("Order not found", 404)
    run("UPDATE order_items SET done=? WHERE id=? AND order_id=?",
        (1 if d.get("done") else 0, intval(d.get("item_id")), o["id"]))
    commit()
    return jsonify({"ok": True})


@bp.post("/orders/<ref>/status")
@roles("owner", "manager", "waiter", "kitchen")
def order_status(ref):
    o = order_ref(ref)
    d = request.get_json(silent=True) or {}
    st = d.get("status")
    if not o:
        return api_error("Order not found", 404)
    if st not in ("new", "cooking", "ready", "served"):
        return api_error("Bad status")
    u = current_user()
    if u["role"] == "waiter" and st not in ("served",):
        return api_error("Only the kitchen can do this", 403)
    if o["status"] == "cancelled" or o["pay_status"] in ("paid", "due", "cancelled"):
        return api_error("This order is closed")
    t = now()
    if st == "cooking":
        run("UPDATE orders SET status='cooking', accepted_at=COALESCE(accepted_at,?) WHERE id=?", (t, o["id"]))
        deduct_items(o["id"])
    elif st == "ready":
        run("UPDATE orders SET status='ready', accepted_at=COALESCE(accepted_at,?), ready_at=COALESCE(ready_at,?) WHERE id=?",
            (t, t, o["id"]))
        deduct_items(o["id"])
        if o["status"] != "ready":
            where = ("Table " + row("SELECT name FROM dtables WHERE id=?", (o["table_id"],))["name"]) if o["table_id"] else \
                ("Delivery" if o["type"] == "delivery" else "Parcel")
            notify("ready", "Ready · order #%s" % o["ticket_no"], where, "order", o["id"], o["branch_id"])
    elif st == "served":
        run("UPDATE orders SET status='served', accepted_at=COALESCE(accepted_at,?), ready_at=COALESCE(ready_at,?), served_at=? WHERE id=?",
            (t, t, t, o["id"]))
        deduct_items(o["id"])
    else:
        run("UPDATE orders SET status='new', accepted_at=NULL WHERE id=?", (o["id"],))
    commit()
    return jsonify({"ok": True, "order": order_full(row("SELECT * FROM orders WHERE id=?", (o["id"],)))})


@bp.post("/orders/<ref>/transfer")
@roles("owner", "manager", "waiter")
def order_transfer(ref):
    o = order_ref(ref)
    d = request.get_json(silent=True) or {}
    if not o or o["pay_status"] != "open" or o["type"] != "dine":
        return api_error("Only open table orders can be moved")
    t = row("SELECT * FROM dtables WHERE id=? AND branch_id=?", (intval(d.get("table_id")), o["branch_id"]))
    if not t:
        return api_error("Choose a table")
    run("UPDATE orders SET table_id=? WHERE id=?", (t["id"], o["id"]))
    if o["table_id"] and not row("SELECT 1 FROM orders x WHERE table_id=? AND id!=? AND pay_status='open' AND status!='cancelled'",
                                 (o["table_id"], o["id"])):
        run("UPDATE dtables SET call_waiter=0, call_bill=0 WHERE id=?", (o["table_id"],))
    commit()
    return jsonify({"ok": True, "order": order_full(row("SELECT * FROM orders WHERE id=?", (o["id"],)))})


@bp.post("/orders/<ref>/cancel")
@roles("owner", "manager", "waiter")
def order_cancel(ref):
    o = order_ref(ref)
    if not o:
        return api_error("Order not found", 404)
    if o["pay_status"] in ("paid", "due"):
        return api_error("A paid bill can't be cancelled here")
    run("UPDATE orders SET status='cancelled', pay_status='cancelled' WHERE id=?", (o["id"],))
    if o["table_id"] and not row("SELECT 1 FROM orders x WHERE table_id=? AND pay_status='open' AND status!='cancelled'", (o["table_id"],)):
        run("UPDATE dtables SET call_waiter=0, call_bill=0 WHERE id=?", (o["table_id"],))
    notify("cancelled", "Cancelled · order #%s" % o["ticket_no"], "by " + current_user()["name"], "order", o["id"], o["branch_id"])
    commit()
    return jsonify({"ok": True})


@bp.delete("/orders/<ref>")
@roles("owner", "manager")
def order_delete(ref):
    o = order_ref(ref)
    if not o:
        return api_error("Order not found", 404)
    if current_user()["role"] != "owner" and o["pay_status"] in ("paid", "due"):
        return api_error("Only the owner can delete a paid bill", 403)
    run("DELETE FROM order_items WHERE order_id=?", (o["id"],))
    run("UPDATE orders SET merged_into=NULL WHERE merged_into=?", (o["id"],))
    run("DELETE FROM orders WHERE id=?", (o["id"],))
    commit()
    return jsonify({"ok": True})


@bp.post("/coupons/check")
@roles("owner", "manager", "waiter")
def coupon_check():
    d = request.get_json(silent=True) or {}
    c, amt, err = coupon_value(d.get("code"), money(d.get("base")))
    if err:
        return api_error(err)
    return jsonify({"ok": True, "amount": amt, "code": c["code"], "type": c["type"], "value": c["value"]})


@bp.get("/guests/lookup")
@roles("owner", "manager", "waiter")
def guest_lookup():
    m = re.sub(r"[^0-9+]", "", request.args.get("mobile", ""))
    g_ = row("SELECT name,mobile,points,visits FROM guests WHERE mobile=?", (m,))
    s = get_settings()
    return jsonify({"ok": True, "guest": g_, "point_value": num(s["point_value"], 1), "points_on": num(s["points_per_100"]) > 0})


@bp.post("/orders/<ref>/pay")
@roles("owner", "manager", "waiter")
def order_pay(ref):
    o = order_ref(ref)
    d = request.get_json(silent=True) or {}
    if not o:
        return api_error("Order not found", 404)
    if o["status"] == "cancelled" or o["pay_status"] == "cancelled":
        return api_error("This order was cancelled")
    method = d.get("method")
    if method not in ("cash", "bkash", "nagad", "card", "due"):
        return api_error("Choose how the guest paid")
    t = now()
    # --- collecting an old due
    if o["pay_status"] == "due":
        if method == "due":
            return api_error("Choose how the due was paid")
        run("UPDATE orders SET pay_status='paid', pay_method=?, paid_at=? WHERE id=?", (method, t, o["id"]))
        commit()
        return jsonify({"ok": True, "order": order_full(row("SELECT * FROM orders WHERE id=?", (o["id"],)))})
    if o["pay_status"] == "paid":
        return jsonify({"ok": True, "duplicate": True, "order": order_full(o)})
    s = get_settings(o["branch_id"])
    # --- merge other open orders of the same table into this bill
    for oid2 in (d.get("include_ids") or [])[:20]:
        o2 = order_ref(oid2)
        if o2 and o2["id"] != o["id"] and o2["table_id"] == o["table_id"] and o["table_id"] and \
                o2["pay_status"] == "open" and o2["status"] != "cancelled":
            run("UPDATE order_items SET order_id=? WHERE order_id=?", (o["id"], o2["id"]))
            run("UPDATE orders SET merged_into=?, pay_status='merged', status='served' WHERE id=?", (o["id"], o2["id"]))
    sub = row("SELECT COALESCE(SUM(price*qty),0) s FROM order_items WHERE order_id=?", (o["id"],))["s"]
    # discount
    dv = max(0, money(d.get("discount_value")))
    disc = sub * dv / 100.0 if d.get("discount_type") == "pct" else dv
    disc = min(round(disc, 2), sub)
    # coupon
    c, camt, cerr = coupon_value(d.get("coupon"), sub - disc)
    if d.get("coupon") and cerr:
        return api_error(cerr)
    # points
    mobile = upsert_guest(clean(d.get("guest_mobile"), 20) or o["guest_mobile"], o["guest_name"]) or ""
    pts, pamt = 0, 0.0
    pv = num(s["point_value"], 1)
    if mobile and d.get("redeem") and pv > 0 and num(s["points_per_100"]) > 0:
        gr = row("SELECT points FROM guests WHERE mobile=?", (mobile,))
        remain = max(sub - disc - camt, 0)
        pts = int(min(gr["points"], math.floor(remain / pv)))
        pamt = round(pts * pv, 2)
    tt = calc_totals(sub, disc, camt, pamt, o["delivery_charge"], s["service_pct"], s["vat_pct"])
    deduct_items(o["id"])
    ps = "due" if method == "due" else "paid"
    recv = money(d.get("cash_received")) if method == "cash" else 0
    run("UPDATE orders SET subtotal=?,discount=?,coupon_code=?,coupon_amt=?,points_used=?,points_amt=?,service=?,vat=?,total=?,"
        "pay_status=?,pay_method=?,cash_received=?,paid_at=?,guest_mobile=?,status=CASE WHEN status='cancelled' THEN status ELSE 'served' END,"
        "served_at=COALESCE(served_at,?),ready_at=COALESCE(ready_at,?),accepted_at=COALESCE(accepted_at,?) WHERE id=?",
        (tt["subtotal"], tt["discount"], c["code"] if c else "", tt["coupon"], pts, tt["points"], tt["service"], tt["vat"],
         tt["total"], ps, method, recv, t, mobile, t, t, t, o["id"]))
    if c:
        run("UPDATE coupons SET used=used+1 WHERE id=?", (c["id"],))
    if mobile:
        earn = int(math.floor(tt["after"] / 100.0 * num(s["points_per_100"])))
        run("UPDATE guests SET visits=visits+1, spent=spent+?, points=MAX(points-?+?,0), last_visit=? WHERE mobile=?",
            (tt["total"], pts, earn, t, mobile))
    if method == "due":
        notify("due", "Due · order #%s" % o["ticket_no"], "Tk %g to collect%s" % (tt["total"], " from " + mobile if mobile else ""),
               "order", o["id"], o["branch_id"])
    if o["table_id"] and not row("SELECT 1 FROM orders x WHERE table_id=? AND id!=? AND pay_status='open' AND status!='cancelled'",
                                 (o["table_id"], o["id"])):
        run("UPDATE dtables SET call_waiter=0, call_bill=0 WHERE id=?", (o["table_id"],))
    commit()
    return jsonify({"ok": True, "order": order_full(row("SELECT * FROM orders WHERE id=?", (o["id"],)))})


@bp.get("/orders")
@roles("owner", "manager", "waiter")
def orders_list():
    bid = branch_id()
    a = request.args
    where, args = ["o.branch_id=?", "o.merged_into IS NULL"], [bid]
    if a.get("from"):
        where.append("substr(o.created_at,1,10)>=?"); args.append(a["from"][:10])
    if a.get("to"):
        where.append("substr(o.created_at,1,10)<=?"); args.append(a["to"][:10])
    if a.get("type") in ("dine", "parcel", "delivery"):
        where.append("o.type=?"); args.append(a["type"])
    if a.get("source") in SOURCES:
        where.append("o.source=?"); args.append(a["source"])
    if a.get("method") in ("cash", "bkash", "nagad", "card", "due"):
        where.append("o.pay_method=?"); args.append(a["method"])
    st = a.get("state")
    if st == "open":
        where.append("o.pay_status='open' AND o.status!='cancelled'")
    elif st == "paid":
        where.append("o.pay_status='paid'")
    elif st == "due":
        where.append("o.pay_status='due'")
    elif st == "cancelled":
        where.append("o.status='cancelled'")
    q = clean(a.get("q"), 40)
    if q:
        where.append("(CAST(o.ticket_no AS TEXT)=? OR o.guest_mobile LIKE ? OR o.guest_name LIKE ?)")
        args += [q.lstrip("#"), "%" + q + "%", "%" + q + "%"]
    lim = max(1, min(intval(a.get("limit"), 100), 300))
    data = rows("SELECT o.*, t.name table_name FROM orders o LEFT JOIN dtables t ON t.id=o.table_id WHERE " + " AND ".join(where) +
                " ORDER BY o.id DESC LIMIT ?", args + [lim])
    for o in data:
        o["items_text"] = ", ".join("%s×%d" % (i["name"], i["qty"]) for i in
                                    rows("SELECT name,qty FROM order_items WHERE order_id=? LIMIT 6", (o["id"],)))
    return jsonify({"ok": True, "orders": data})


# ================================================================ kitchen
@bp.get("/kitchen")
@roles("owner", "manager", "kitchen")
def kitchen():
    bid = branch_id()
    out = []
    for o in rows("SELECT * FROM orders o WHERE o.branch_id=? AND o.pay_status='open' AND o.status IN ('new','cooking','ready') "
                  "AND o.merged_into IS NULL ORDER BY o.id", (bid,)):
        out.append(order_full(o))
    return jsonify({
        "ok": True, "orders": out,
        "counts": {k: sum(1 for o in out if o["status"] == k) for k in ("new", "cooking", "ready")},
        "dishes": [{"id": d["id"], "name": d["name"], "name_bn": d["name_bn"], "available": d["available"]}
                   for d in rows("SELECT id,name,name_bn,available FROM dishes WHERE branch_id=? ORDER BY section_id,sort,id", (bid,))],
        "server_time": now(),
    })


@bp.post("/dishes/<int:did>/available")
@roles("owner", "manager", "kitchen")
def dish_available(did):
    d = request.get_json(silent=True) or {}
    run("UPDATE dishes SET available=? WHERE id=? AND branch_id=?", (1 if d.get("available") else 0, did, branch_id()))
    commit()
    return jsonify({"ok": True})


# ================================================================ notices
@bp.get("/notifications")
@login_required
def notif_list():
    bid = branch_id()
    kind = request.args.get("kind", "")
    where, args = ["branch_id=?"], [bid]
    if current_user()["role"] == "kitchen":
        where.append("kind IN ('new_order','cancelled')")
    if kind and kind != "all":
        where.append("kind=?"); args.append(kind)
    data = rows("SELECT * FROM notifications WHERE " + " AND ".join(where) + " ORDER BY id DESC LIMIT 200", args)
    unread = row("SELECT COUNT(*) c FROM notifications WHERE branch_id=? AND seen=0", (bid,))["c"]
    return jsonify({"ok": True, "items": data, "unread": unread})


@bp.post("/notifications/seen")
@login_required
def notif_seen():
    d = request.get_json(silent=True) or {}
    ids = [intval(i) for i in (d.get("ids") or [])][:500]
    if d.get("all"):
        run("UPDATE notifications SET seen=1 WHERE branch_id=?", (branch_id(),))
    elif ids:
        run("UPDATE notifications SET seen=1 WHERE branch_id=? AND id IN (%s)" % ",".join("?" * len(ids)), [branch_id()] + ids)
    commit()
    return jsonify({"ok": True})


@bp.post("/notifications/delete")
@roles("owner", "manager", "waiter")
def notif_delete():
    d = request.get_json(silent=True) or {}
    if d.get("all"):
        run("DELETE FROM notifications WHERE branch_id=?", (branch_id(),))
    else:
        ids = [intval(i) for i in (d.get("ids") or [])][:500]
        if ids:
            run("DELETE FROM notifications WHERE branch_id=? AND id IN (%s)" % ",".join("?" * len(ids)), [branch_id()] + ids)
    commit()
    return jsonify({"ok": True})


# ================================================================ bookings
@bp.get("/bookings")
@roles("owner", "manager", "waiter")
def bookings_list():
    d0 = request.args.get("date") or today()
    start = datetime.strptime(today(), "%Y-%m-%d")
    days = [(start + timedelta(days=i)).strftime("%Y-%m-%d") for i in range(7)]
    data = rows("SELECT b.*, t.name table_name FROM bookings b LEFT JOIN dtables t ON t.id=b.table_id "
                "WHERE b.branch_id=? AND b.date>=? AND b.date<=? ORDER BY b.date,b.time", (branch_id(), days[0], days[-1]))
    return jsonify({"ok": True, "bookings": data, "days": days, "online_on": get_settings()["bookings_on"] == "1"})


def valid_date(s):
    try:
        datetime.strptime(s, "%Y-%m-%d")
        return True
    except Exception:
        return False


@bp.post("/bookings")
@roles("owner", "manager", "waiter")
def bookings_add():
    d = request.get_json(silent=True) or {}
    nm, ph = clean(d.get("name"), 60), clean(d.get("phone"), 20)
    if not nm or not ph:
        return api_error("Enter the guest's name and phone")
    if not valid_date(d.get("date", "")):
        return api_error("Choose a date")
    tid = intval(d.get("table_id")) or None
    if tid:
        c = table_clash(branch_id(), tid, d["date"], clean(d.get("time"), 5) or "19:00")
        if c:
            return api_error("That table is already booked at %s for %s — pick another table or time" % (c["time"], c["name"]))
    bid = run("INSERT INTO bookings(branch_id,name,phone,email,date,time,party,table_id,notes,status,source,created_at) "
              "VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
              (branch_id(), nm, ph, clean(d.get("email"), 80), d["date"], clean(d.get("time"), 5) or "19:00",
               max(1, min(intval(d.get("party"), 2), 200)), tid, clean(d.get("notes"), 250), "confirmed", "phone", now()))
    upsert_guest(ph, nm)
    commit()
    return jsonify({"ok": True, "id": bid})


@bp.post("/bookings/<int:bid_>/status")
@roles("owner", "manager", "waiter")
def bookings_status(bid_):
    d = request.get_json(silent=True) or {}
    b = row("SELECT * FROM bookings WHERE id=? AND branch_id=?", (bid_, branch_id()))
    if not b:
        return api_error("Booking not found", 404)
    st = d.get("status")
    if st in ("confirmed", "seated", "cancelled"):
        run("UPDATE bookings SET status=? WHERE id=?", (st, bid_))
    if "table_id" in d:
        tid = intval(d.get("table_id")) or None
        if tid:
            c = table_clash(branch_id(), tid, b["date"], b["time"], bid_)
            if c:
                return api_error("Table is already booked at %s for %s — pick another table" % (c["time"], c["name"]))
        run("UPDATE bookings SET table_id=? WHERE id=?", (tid, bid_))
    commit()
    return jsonify({"ok": True})


@bp.delete("/bookings/<int:bid_>")
@roles("owner", "manager")
def bookings_del(bid_):
    run("DELETE FROM bookings WHERE id=? AND branch_id=?", (bid_, branch_id()))
    commit()
    return jsonify({"ok": True})


# ================================================================ cash closing
def shift_info(bid):
    last = row("SELECT * FROM cash_closings WHERE branch_id=? ORDER BY id DESC LIMIT 1", (bid,))
    since = last["created_at"] if last else today() + " 00:00:00"
    start = last["left_next"] if last else 0
    c = row("SELECT COUNT(*) n, COALESCE(SUM(total),0) t FROM orders WHERE branch_id=? AND pay_status='paid' AND pay_method='cash' "
            "AND merged_into IS NULL AND paid_at>?", (bid, since))
    return {"start": round(start, 2), "cash_bills": c["n"], "cash_sales": round(c["t"], 2),
            "expected": round(start + c["t"], 2), "since": since}


@bp.get("/cash")
@roles("owner", "manager")
def cash_get():
    bid = branch_id()
    return jsonify({"ok": True, "shift": shift_info(bid),
                    "history": rows("SELECT * FROM cash_closings WHERE branch_id=? ORDER BY id DESC LIMIT 60", (bid,))})


@bp.post("/cash/close")
@roles("owner", "manager")
def cash_close():
    d = request.get_json(silent=True) or {}
    bid = branch_id()
    sh = shift_info(bid)
    counted, paid_out, left = money(d.get("counted")), money(d.get("paid_out")), money(d.get("left_next"))
    if d.get("counted") in (None, ""):
        return api_error("Count the cash and enter it")
    should = round(sh["expected"] - paid_out, 2)
    diff = round(counted - should, 2)
    if left > counted:
        return api_error("You can't leave more than you counted")
    run("INSERT INTO cash_closings(branch_id,created_at,start_float,cash_sales,cash_bills,expected,counted,paid_out,left_next,diff,note,closed_by) "
        "VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
        (bid, now(), sh["start"], sh["cash_sales"], sh["cash_bills"], should, counted, paid_out, left, diff,
         clean(d.get("note"), 200), current_user()["name"]))
    if d.get("to_expense") and paid_out > 0:
        run("INSERT INTO expenses(branch_id,date,category,amount,note,created_at) VALUES(?,?,?,?,?,?)",
            (bid, today(), "Other", paid_out, "Paid from drawer: " + (clean(d.get("note"), 100) or "cash closing"), now()))
    commit()
    return jsonify({"ok": True, "diff": diff})


@bp.post("/cash/drawer")
@roles("owner", "manager", "waiter")
def cash_drawer():
    run("INSERT INTO drawer_events(branch_id,who,created_at) VALUES(?,?,?)", (branch_id(), current_user()["name"], now()))
    commit()
    return jsonify({"ok": True})
