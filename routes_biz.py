"""Menu, stock, accounts, staff, team, branches, guests, settings."""
import csv
import io
import re
import secrets
import zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta

from flask import Blueprint, jsonify, request, session
from werkzeug.security import generate_password_hash

from helpers import *  # noqa
import helpers as H
import db as dbm

bp = Blueprint("biz", __name__, url_prefix="/api")

PRESET_BN = {
    "Starters": "স্টার্টার", "Soups & salads": "স্যুপ ও সালাদ", "Rice & biryani": "ভাত ও বিরিয়ানি",
    "Fish & meat": "মাছ ও মাংস", "Bhorta & vegetables": "ভর্তা ও সবজি", "Chinese": "চাইনিজ",
    "Fast food": "ফাস্ট ফুড", "Drinks": "পানীয়", "Sweets": "মিষ্টি",
}
EXPENSE_CATS = ["Market & ingredients", "Gas & utilities", "Rent", "Salaries", "Maintenance", "Transport", "Other"]


# ================================================================ menu
@bp.get("/menu")
@roles("owner", "manager")
def menu_get():
    from routes_ops import dishes_payload
    bid = branch_id()
    return jsonify({"ok": True, "sections": rows("SELECT * FROM sections WHERE branch_id=? ORDER BY sort,id", (bid,)),
                    "dishes": dishes_payload(bid)})


@bp.post("/sections")
@roles("owner", "manager")
def section_add():
    d = request.get_json(silent=True) or {}
    nm = clean(d.get("name"), 60)
    if not nm:
        return api_error("Enter the section name")
    bid = branch_id()
    mx = row("SELECT COALESCE(MAX(sort),0) m FROM sections WHERE branch_id=?", (bid,))["m"]
    sid = run("INSERT INTO sections(branch_id,name,name_bn,sort) VALUES(?,?,?,?)",
              (bid, nm, clean(d.get("name_bn"), 60), intval(d.get("sort"), mx + 1)))
    commit()
    return jsonify({"ok": True, "id": sid})


@bp.post("/sections/preset")
@roles("owner", "manager")
def section_preset():
    d = request.get_json(silent=True) or {}
    bid = branch_id()
    mx = row("SELECT COALESCE(MAX(sort),0) m FROM sections WHERE branch_id=?", (bid,))["m"]
    n = 0
    for nm in (d.get("names") or [])[:20]:
        if nm in PRESET_BN and not row("SELECT 1 FROM sections WHERE branch_id=? AND name=?", (bid, nm)):
            n += 1
            run("INSERT INTO sections(branch_id,name,name_bn,sort) VALUES(?,?,?,?)", (bid, nm, PRESET_BN[nm], mx + n))
    commit()
    return jsonify({"ok": True, "added": n})


@bp.put("/sections/<int:sid>")
@roles("owner", "manager")
def section_edit(sid):
    d = request.get_json(silent=True) or {}
    s = row("SELECT * FROM sections WHERE id=? AND branch_id=?", (sid, branch_id()))
    if not s:
        return api_error("Section not found", 404)
    run("UPDATE sections SET name=?, name_bn=?, sort=? WHERE id=?",
        (clean(d.get("name"), 60) or s["name"], clean(d.get("name_bn"), 60), intval(d.get("sort"), s["sort"]), sid))
    commit()
    return jsonify({"ok": True})


@bp.delete("/sections/<int:sid>")
@roles("owner", "manager")
def section_del(sid):
    if row("SELECT 1 FROM dishes WHERE section_id=? AND branch_id=?", (sid, branch_id())):
        return api_error("Move or delete the dishes in this section first")
    run("DELETE FROM sections WHERE id=? AND branch_id=?", (sid, branch_id()))
    commit()
    return jsonify({"ok": True})


def dish_from_request(existing=None):
    f = request.form if request.form else (request.get_json(silent=True) or {})
    name = clean(f.get("name"), 100)
    if not name:
        return None, "Enter the dish name"
    sid = intval(f.get("section_id")) or None
    if sid and not row("SELECT 1 FROM sections WHERE id=? AND branch_id=?", (sid, branch_id())):
        return None, "Choose a section"
    data = {
        "name": name, "name_bn": clean(f.get("name_bn"), 100), "section_id": sid,
        "price": max(0, money(f.get("price"))), "cost": max(0, money(f.get("cost"))),
        "description": clean(f.get("description"), 400), "description_bn": clean(f.get("description_bn"), 400),
        "available": 0 if str(f.get("available", "1")) in ("0", "false", "False") else 1,
    }
    img = request.files.get("image")
    if img and img.filename:
        p = save_upload(img)
        if not p:
            return None, "Photo must be a PNG, JPG, WEBP or GIF image"
        data["image"] = p
    elif str(f.get("remove_image", "")) in ("1", "true"):
        data["image"] = ""
    return data, None


@bp.post("/dishes")
@roles("owner", "manager")
def dish_add():
    data, err = dish_from_request()
    if err:
        return api_error(err)
    bid = branch_id()
    mx = row("SELECT COALESCE(MAX(sort),0) m FROM dishes WHERE branch_id=?", (bid,))["m"]
    did = run("INSERT INTO dishes(branch_id,section_id,name,name_bn,price,cost,description,description_bn,image,available,sort) "
              "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
              (bid, data["section_id"], data["name"], data["name_bn"], data["price"], data["cost"], data["description"],
               data["description_bn"], data.get("image", ""), data["available"], mx + 1))
    commit()
    return jsonify({"ok": True, "id": did})


@bp.put("/dishes/<int:did>")
@roles("owner", "manager")
def dish_edit(did):
    cur = row("SELECT * FROM dishes WHERE id=? AND branch_id=?", (did, branch_id()))
    if not cur:
        return api_error("Dish not found", 404)
    data, err = dish_from_request(cur)
    if err:
        return api_error(err)
    data.setdefault("image", cur["image"])
    if recipe_cost(did) is not None:
        data["cost"] = recipe_cost(did)
    run("UPDATE dishes SET section_id=?,name=?,name_bn=?,price=?,cost=?,description=?,description_bn=?,image=?,available=? WHERE id=?",
        (data["section_id"], data["name"], data["name_bn"], data["price"], data["cost"], data["description"],
         data["description_bn"], data["image"], data["available"], did))
    commit()
    return jsonify({"ok": True})


@bp.delete("/dishes/<int:did>")
@roles("owner", "manager")
def dish_del(did):
    run("DELETE FROM recipes WHERE dish_id=?", (did,))
    run("DELETE FROM dishes WHERE id=? AND branch_id=?", (did, branch_id()))
    commit()
    return jsonify({"ok": True})


# ---- bulk import (CSV or XLSX; no third-party libs)
def read_xlsx(stream):
    z = zipfile.ZipFile(stream)
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        root = ET.fromstring(z.read("xl/sharedStrings.xml"))
        for si in root.findall("m:si", ns):
            shared.append("".join(t.text or "" for t in si.iter("{%s}t" % ns["m"])))
    names = sorted(n for n in z.namelist() if n.startswith("xl/worksheets/sheet"))
    if not names:
        return []
    sheet = ET.fromstring(z.read(names[0]))
    out = []
    for r in sheet.iter("{%s}row" % ns["m"]):
        cells = {}
        for c in r.findall("m:c", ns):
            ref = c.get("r", "")
            col = 0
            for ch in re.sub(r"[0-9]", "", ref):
                col = col * 26 + (ord(ch.upper()) - 64)
            v = c.find("m:v", ns)
            val = ""
            if c.get("t") == "s" and v is not None:
                val = shared[int(v.text)]
            elif c.get("t") == "inlineStr":
                val = "".join(t.text or "" for t in c.iter("{%s}t" % ns["m"]))
            elif v is not None:
                val = v.text or ""
            cells[col] = val
        if cells:
            out.append([cells.get(i, "") for i in range(1, max(cells) + 1)])
    return out


@bp.get("/menu/template.csv")
@roles("owner", "manager")
def menu_template():
    return csv_response("menu-template.csv",
                        ["Section", "Section (Bangla)", "Dish", "Dish (Bangla)", "Price", "Food cost", "Description"],
                        [["Rice & biryani", "ভাত ও বিরিয়ানি", "Chicken Biryani", "চিকেন বিরিয়ানি", 220, 110, "Aromatic basmati with chicken"],
                         ["Drinks", "পানীয়", "Lemon Soda", "লেবু সোডা", 60, 15, ""]])


@bp.post("/menu/import")
@roles("owner", "manager")
def menu_import():
    f = request.files.get("file")
    if not f or not f.filename:
        return api_error("Choose a CSV or Excel file")
    name = f.filename.lower()
    try:
        if name.endswith(".xlsx"):
            data = read_xlsx(f.stream)
        elif name.endswith(".csv") or name.endswith(".txt"):
            txt = f.stream.read().decode("utf-8-sig", errors="replace")
            data = list(csv.reader(io.StringIO(txt)))
        else:
            return api_error("Use a .csv or .xlsx file (save Excel as .xlsx)")
    except Exception:
        return api_error("Could not read that file")
    if len(data) < 2:
        return api_error("The file has no dishes")
    head = [re.sub(r"[^a-z]", "", h.lower()) for h in data[0]]

    def col(*names):
        for n in names:
            if n in head:
                return head.index(n)
        return None
    c_sec, c_secbn = col("section", "category"), col("sectionbangla", "categorybangla", "sectionbn")
    c_dish, c_dbn = col("dish", "name", "item"), col("dishbangla", "namebangla", "dishbn")
    c_price, c_cost, c_desc = col("price"), col("foodcost", "cost"), col("description")
    if c_dish is None or c_price is None:
        return api_error("Columns needed: Section, Dish, Price (see the template)")
    bid = branch_id()
    added = skipped = 0

    def g_(r, i):
        return clean(r[i], 120) if i is not None and i < len(r) else ""
    for r in data[1:2001]:
        nm = g_(r, c_dish)
        if not nm:
            continue
        sec_name = g_(r, c_sec) or "Menu"
        sec = row("SELECT id FROM sections WHERE branch_id=? AND LOWER(name)=?", (bid, sec_name.lower()))
        if not sec:
            mx = row("SELECT COALESCE(MAX(sort),0) m FROM sections WHERE branch_id=?", (bid,))["m"]
            sid = run("INSERT INTO sections(branch_id,name,name_bn,sort) VALUES(?,?,?,?)",
                      (bid, sec_name, g_(r, c_secbn) or PRESET_BN.get(sec_name, ""), mx + 1))
        else:
            sid = sec["id"]
        if row("SELECT 1 FROM dishes WHERE branch_id=? AND section_id=? AND LOWER(name)=?", (bid, sid, nm.lower())):
            skipped += 1
            continue
        mx = row("SELECT COALESCE(MAX(sort),0) m FROM dishes WHERE branch_id=?", (bid,))["m"]
        run("INSERT INTO dishes(branch_id,section_id,name,name_bn,price,cost,description,available,sort) VALUES(?,?,?,?,?,?,?,1,?)",
            (bid, sid, nm, g_(r, c_dbn), max(0, money(g_(r, c_price))), max(0, money(g_(r, c_cost))), g_(r, c_desc), mx + 1))
        added += 1
    commit()
    return jsonify({"ok": True, "added": added, "skipped": skipped})


# ================================================================ stock
@bp.get("/ingredients")
@roles("owner", "manager")
def ing_list():
    return jsonify({"ok": True, "ingredients": rows("SELECT * FROM ingredients WHERE branch_id=? ORDER BY name", (branch_id(),))})


def ing_data(d):
    nm = clean(d.get("name"), 60)
    if not nm:
        return None, "Enter the ingredient name"
    unit = d.get("unit") if d.get("unit") in ("kg", "g", "L", "ml", "pcs") else "kg"
    return (nm, unit, num(d.get("stock")), max(0, num(d.get("low"))), max(0, num(d.get("cost")))), None


@bp.post("/ingredients")
@roles("owner", "manager")
def ing_add():
    v, err = ing_data(request.get_json(silent=True) or {})
    if err:
        return api_error(err)
    iid = run("INSERT INTO ingredients(branch_id,name,unit,stock,low,cost) VALUES(?,?,?,?,?,?)", (branch_id(),) + v)
    if v[2]:
        run("INSERT INTO stock_log(branch_id,ingredient_id,kind,delta,note,created_at) VALUES(?,?,?,?,?,?)",
            (branch_id(), iid, "count", v[2], "Opening stock", now()))
    commit()
    return jsonify({"ok": True, "id": iid})


@bp.put("/ingredients/<int:iid>")
@roles("owner", "manager")
def ing_edit(iid):
    d = request.get_json(silent=True) or {}
    cur = row("SELECT * FROM ingredients WHERE id=? AND branch_id=?", (iid, branch_id()))
    if not cur:
        return api_error("Not found", 404)
    d.setdefault("stock", cur["stock"])
    v, err = ing_data(d)
    if err:
        return api_error(err)
    run("UPDATE ingredients SET name=?,unit=?,low=?,cost=? WHERE id=?", (v[0], v[1], v[3], v[4], iid))
    refresh_dish_costs()
    commit()
    return jsonify({"ok": True})


@bp.delete("/ingredients/<int:iid>")
@roles("owner", "manager")
def ing_del(iid):
    run("DELETE FROM recipes WHERE ingredient_id=?", (iid,))
    run("DELETE FROM stock_log WHERE ingredient_id=? AND branch_id=?", (iid, branch_id()))
    run("DELETE FROM ingredients WHERE id=? AND branch_id=?", (iid, branch_id()))
    commit()
    return jsonify({"ok": True})


@bp.post("/stock/move")
@roles("owner", "manager")
def stock_move():
    d = request.get_json(silent=True) or {}
    ing = row("SELECT * FROM ingredients WHERE id=? AND branch_id=?", (intval(d.get("ingredient_id")), branch_id()))
    if not ing:
        return api_error("Choose an ingredient")
    kind, q = d.get("kind"), num(d.get("qty"))
    if kind not in ("bought", "wasted", "count") or (q <= 0 and kind != "count") or q < 0:
        return api_error("Enter a quantity")
    if kind == "bought":
        delta = q
        if num(d.get("unit_cost")) > 0:
            run("UPDATE ingredients SET cost=? WHERE id=?", (num(d.get("unit_cost")), ing["id"]))
    elif kind == "wasted":
        delta = -q
    else:
        delta = q - ing["stock"]
    new = round(ing["stock"] + delta, 4)
    run("UPDATE ingredients SET stock=? WHERE id=?", (new, ing["id"]))
    run("INSERT INTO stock_log(branch_id,ingredient_id,kind,delta,note,created_at) VALUES(?,?,?,?,?,?)",
        (branch_id(), ing["id"], kind, round(delta, 4), clean(d.get("note"), 120), now()))
    if ing["low"] and ing["stock"] > ing["low"] and new <= ing["low"]:
        notify("stock", "Low stock: " + ing["name"], "%g %s left" % (new, ing["unit"]), "ingredient", ing["id"])
    refresh_dish_costs()
    commit()
    return jsonify({"ok": True, "stock": new})


@bp.get("/stock/log")
@roles("owner", "manager")
def stock_log():
    where, args = ["l.branch_id=?"], [branch_id()]
    if intval(request.args.get("ingredient_id")):
        where.append("l.ingredient_id=?"); args.append(intval(request.args["ingredient_id"]))
    k = request.args.get("kind")
    if k in ("bought", "used", "wasted", "count"):
        where.append("l.kind=?"); args.append(k)
    return jsonify({"ok": True, "log": rows(
        "SELECT l.*, i.name, i.unit FROM stock_log l JOIN ingredients i ON i.id=l.ingredient_id WHERE " + " AND ".join(where) +
        " ORDER BY l.id DESC LIMIT 300", args)})


@bp.get("/recipes")
@roles("owner", "manager")
def recipes_get():
    bid = branch_id()
    out = []
    for d in rows("SELECT d.id,d.name,d.name_bn,d.price,d.cost,s.name section FROM dishes d LEFT JOIN sections s ON s.id=d.section_id "
                  "WHERE d.branch_id=? ORDER BY s.sort,d.sort,d.id", (bid,)):
        d["lines"] = rows("SELECT r.ingredient_id, r.qty, i.name, i.unit, i.cost FROM recipes r JOIN ingredients i ON i.id=r.ingredient_id "
                          "WHERE r.dish_id=?", (d["id"],))
        out.append(d)
    return jsonify({"ok": True, "dishes": out})


@bp.put("/recipes/<int:did>")
@roles("owner", "manager")
def recipes_put(did):
    d = request.get_json(silent=True) or {}
    if not row("SELECT 1 FROM dishes WHERE id=? AND branch_id=?", (did, branch_id())):
        return api_error("Dish not found", 404)
    run("DELETE FROM recipes WHERE dish_id=?", (did,))
    seen = set()
    for ln in (d.get("lines") or [])[:40]:
        iid, q = intval(ln.get("ingredient_id")), num(ln.get("qty"))
        if q > 0 and iid not in seen and row("SELECT 1 FROM ingredients WHERE id=? AND branch_id=?", (iid, branch_id())):
            seen.add(iid)
            run("INSERT INTO recipes(dish_id,ingredient_id,qty) VALUES(?,?,?)", (did, iid, q))
    c = recipe_cost(did)
    if c is not None:
        run("UPDATE dishes SET cost=? WHERE id=?", (c, did))
    commit()
    return jsonify({"ok": True, "cost": c})


# ================================================================ accounts
def period_dates():
    f = request.args.get("from") or today()
    t = request.args.get("to") or f
    try:
        datetime.strptime(f, "%Y-%m-%d"); datetime.strptime(t, "%Y-%m-%d")
    except ValueError:
        f = t = today()
    return f, t


def build_report(bid, f, t):
    paid = "branch_id=? AND pay_status IN ('paid','due') AND merged_into IS NULL AND substr(paid_at,1,10)>=? AND substr(paid_at,1,10)<=?"
    a = (bid, f, t)
    s = row("SELECT COUNT(*) n, COALESCE(SUM(total),0) total, COALESCE(SUM(subtotal),0) sub, "
            "COALESCE(SUM(discount+coupon_amt+points_amt),0) disc FROM orders WHERE " + paid, a)
    collected = row("SELECT COALESCE(SUM(total),0) t FROM orders WHERE " + paid + " AND pay_status='paid'", a)["t"]
    cost = row("SELECT COALESCE(SUM(i.cost*i.qty),0) c FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.branch_id=? "
               "AND o.pay_status IN ('paid','due') AND o.merged_into IS NULL AND substr(o.paid_at,1,10)>=? AND substr(o.paid_at,1,10)<=?", a)["c"]
    exp = row("SELECT COUNT(*) n, COALESCE(SUM(amount),0) t FROM expenses WHERE branch_id=? AND date>=? AND date<=?", a)
    net = round(s["sub"] - s["disc"], 2)
    canc = row("SELECT COUNT(*) n, COALESCE(SUM(total),0) t FROM orders WHERE branch_id=? AND status='cancelled' AND substr(created_at,1,10)>=? AND substr(created_at,1,10)<=?", a)
    cook = row("SELECT AVG((julianday(ready_at)-julianday(created_at))*1440) a FROM orders WHERE branch_id=? AND ready_at IS NOT NULL "
               "AND status!='cancelled' AND substr(created_at,1,10)>=? AND substr(created_at,1,10)<=?", a)["a"]
    unpaid = row("SELECT COALESCE(SUM(total),0) t, COUNT(*) n FROM orders WHERE branch_id=? AND pay_status IN ('open','due') AND status!='cancelled' AND merged_into IS NULL", (bid,))
    daily = rows("SELECT substr(paid_at,1,10) d, SUM(total) t FROM orders WHERE " + paid + " GROUP BY d ORDER BY d", a)
    methods = rows("SELECT pay_method m, SUM(total) t, COUNT(*) n FROM orders WHERE " + paid + " GROUP BY pay_method", a)
    hours = rows("SELECT CAST(substr(created_at,12,2) AS INTEGER) h, COUNT(*) n FROM orders WHERE branch_id=? AND status!='cancelled' AND merged_into IS NULL "
                 "AND substr(created_at,1,10)>=? AND substr(created_at,1,10)<=? GROUP BY h ORDER BY h", a)
    top = rows("SELECT i.name, SUM(i.qty) qty, SUM(i.qty*i.price) rev FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.branch_id=? "
               "AND o.pay_status IN ('paid','due') AND substr(o.paid_at,1,10)>=? AND substr(o.paid_at,1,10)<=? GROUP BY i.name ORDER BY qty DESC LIMIT 10", a)
    bytable = rows("SELECT t.name, SUM(o.total) t, COUNT(*) n FROM orders o JOIN dtables t ON t.id=o.table_id WHERE o.branch_id=? AND "
                   "o.pay_status IN ('paid','due') AND o.merged_into IS NULL AND substr(o.paid_at,1,10)>=? AND substr(o.paid_at,1,10)<=? "
                   "GROUP BY t.id ORDER BY t DESC", a)
    return {
        "from": f, "to": t, "bills": s["n"], "collected": round(collected, 2), "avg_bill": round(s["total"] / s["n"], 2) if s["n"] else 0,
        "food_sales": round(s["sub"], 2), "discounts": round(s["disc"], 2), "net_sales": net,
        "food_cost": round(cost, 2), "expenses": round(exp["t"], 2), "expense_n": exp["n"],
        "profit": round(net - cost - exp["t"], 2), "unpaid": round(unpaid["t"], 2), "unpaid_n": unpaid["n"],
        "cancelled_n": canc["n"], "cancelled_val": round(canc["t"], 2),
        "avg_cook": round(cook, 1) if cook else None,
        "daily": daily, "methods": methods, "hours": hours, "top": top, "bytable": bytable,
        "vat": round(row("SELECT COALESCE(SUM(vat),0) v FROM orders WHERE " + paid, a)["v"], 2),
        "service": round(row("SELECT COALESCE(SUM(service),0) v FROM orders WHERE " + paid, a)["v"], 2),
    }


@bp.get("/accounts")
@roles("owner")
def accounts():
    f, t = period_dates()
    r = build_report(branch_id(), f, t)
    r["expense_list"] = rows("SELECT * FROM expenses WHERE branch_id=? AND date>=? AND date<=? ORDER BY date DESC,id DESC",
                             (branch_id(), f, t))
    r["restaurant"] = get_settings()["name"]
    return jsonify({"ok": True, "report": r, "categories": EXPENSE_CATS})


@bp.get("/accounts/export.csv")
@roles("owner")
def accounts_csv():
    f, t = period_dates()
    r = build_report(branch_id(), f, t)
    data = [["Period", "%s to %s" % (f, t)], ["Bills", r["bills"]], ["Total collected", r["collected"]], ["Food sales", r["food_sales"]],
            ["Discounts", r["discounts"]], ["Net sales", r["net_sales"]], ["Food cost", r["food_cost"]],
            ["Other expenses", r["expenses"]], ["Profit", r["profit"]], [], ["Date", "Sales"]]
    data += [[x["d"], x["t"]] for x in r["daily"]]
    data += [[], ["Dish", "Qty", "Revenue"]] + [[x["name"], x["qty"], x["rev"]] for x in r["top"]]
    data += [[], ["Expense date", "Category", "Amount", "Note"]]
    data += [[e["date"], e["category"], e["amount"], e["note"]] for e in
             rows("SELECT * FROM expenses WHERE branch_id=? AND date>=? AND date<=? ORDER BY date", (branch_id(), f, t))]
    return csv_response("accounts-%s-%s.csv" % (f, t), ["Report", ""], data)


@bp.post("/expenses")
@roles("owner")
def expense_add():
    d = request.get_json(silent=True) or {}
    amt = money(d.get("amount"))
    if amt <= 0:
        return api_error("Enter the amount")
    cat = d.get("category") if d.get("category") in EXPENSE_CATS else "Other"
    dt = d.get("date") if (d.get("date") or "")[:4].isdigit() and len(d.get("date")) == 10 else today()
    run("INSERT INTO expenses(branch_id,date,category,amount,note,created_at) VALUES(?,?,?,?,?,?)",
        (branch_id(), dt, cat, amt, clean(d.get("note"), 200), now()))
    commit()
    return jsonify({"ok": True})


@bp.delete("/expenses/<int:eid>")
@roles("owner")
def expense_del(eid):
    run("DELETE FROM expenses WHERE id=? AND branch_id=?", (eid, branch_id()))
    commit()
    return jsonify({"ok": True})


# ================================================================ staff
def own_staff_ids():
    u = current_user()
    return [s["id"] for s in rows("SELECT id FROM staff WHERE user_id=? AND branch_id=?", (u["id"], branch_id()))]


def is_boss():
    return current_user()["role"] in ("owner", "manager")


@bp.get("/staff")
@login_required
def staff_list():
    data = rows("SELECT s.*, u.email user_email FROM staff s LEFT JOIN users u ON u.id=s.user_id WHERE s.branch_id=? ORDER BY s.id", (branch_id(),))
    if not is_boss():
        own = own_staff_ids()
        data = [s for s in data if s["id"] in own]
    users = rows("SELECT id,name,email,role FROM users WHERE active=1 AND (branch_id=? OR branch_id IS NULL)", (branch_id(),)) if is_boss() else []
    return jsonify({"ok": True, "staff": data, "users": users})


def staff_vals(d):
    nm = clean(d.get("name"), 60)
    if not nm:
        return None, "Enter the name"
    uid = intval(d.get("user_id")) or None
    if uid and not row("SELECT 1 FROM users WHERE id=?", (uid,)):
        uid = None
    return (nm, clean(d.get("mobile"), 20), clean(d.get("task"), 40), max(0, money(d.get("salary"))), uid), None


@bp.post("/staff")
@roles("owner", "manager")
def staff_add():
    v, err = staff_vals(request.get_json(silent=True) or {})
    if err:
        return api_error(err)
    run("INSERT INTO staff(branch_id,name,mobile,task,salary,user_id) VALUES(?,?,?,?,?,?)", (branch_id(),) + v)
    commit()
    return jsonify({"ok": True})


@bp.put("/staff/<int:sid>")
@roles("owner", "manager")
def staff_edit(sid):
    v, err = staff_vals(request.get_json(silent=True) or {})
    if err:
        return api_error(err)
    run("UPDATE staff SET name=?,mobile=?,task=?,salary=?,user_id=? WHERE id=? AND branch_id=?", v + (sid, branch_id()))
    commit()
    return jsonify({"ok": True})


@bp.delete("/staff/<int:sid>")
@roles("owner", "manager")
def staff_del(sid):
    if row("SELECT 1 FROM staff WHERE id=? AND branch_id=?", (sid, branch_id())):
        run("DELETE FROM attendance WHERE staff_id=?", (sid,))
        run("DELETE FROM salary_payments WHERE staff_id=?", (sid,))
        run("DELETE FROM staff WHERE id=?", (sid,))
        commit()
    return jsonify({"ok": True})


def visible_staff():
    data = rows("SELECT * FROM staff WHERE branch_id=? ORDER BY id", (branch_id(),))
    if not is_boss():
        own = own_staff_ids()
        data = [s for s in data if s["id"] in own]
    return data


@bp.get("/attendance/today")
@login_required
def att_today():
    td = today()
    out = []
    for s in visible_staff():
        a = row("SELECT * FROM attendance WHERE staff_id=? AND date=?", (s["id"], td))
        s["att"] = a
        s["state"] = ("none" if not a else {"in": "in", "out": "done", "leave": "leave", "absent": "absent"}[a["status"]])
        out.append(s)
    summ = {k: sum(1 for s in out if s["state"] == k) for k in ("in", "done", "leave", "absent", "none")}
    return jsonify({"ok": True, "staff": out, "summary": summ, "now": now()})


@bp.post("/attendance")
@login_required
def att_set():
    d = request.get_json(silent=True) or {}
    sid, act = intval(d.get("staff_id")), d.get("action")
    s = row("SELECT * FROM staff WHERE id=? AND branch_id=?", (sid, branch_id()))
    if not s:
        return api_error("Staff not found", 404)
    if not is_boss() and (sid not in own_staff_ids() or act not in ("in", "out", "undo")):
        return api_error("You can only mark your own attendance", 403)
    td, t = today(), now()
    a = row("SELECT * FROM attendance WHERE staff_id=? AND date=?", (sid, td))
    if act == "in":
        if a:
            run("UPDATE attendance SET status='in', in_at=COALESCE(in_at,?), out_at=NULL WHERE id=?", (t, a["id"]))
        else:
            run("INSERT INTO attendance(staff_id,date,status,in_at) VALUES(?,?,?,?)", (sid, td, "in", t))
    elif act == "out":
        if not a or a["status"] != "in":
            return api_error("Not clocked in")
        run("UPDATE attendance SET status='out', out_at=? WHERE id=?", (t, a["id"]))
    elif act in ("leave", "absent"):
        if a:
            run("UPDATE attendance SET status=?, in_at=NULL, out_at=NULL WHERE id=?", (act, a["id"]))
        else:
            run("INSERT INTO attendance(staff_id,date,status) VALUES(?,?,?)", (sid, td, act))
    elif act == "undo":
        if a and a["status"] == "out":
            run("UPDATE attendance SET status='in', out_at=NULL WHERE id=?", (a["id"],))
        elif a:
            run("DELETE FROM attendance WHERE id=?", (a["id"],))
    else:
        return api_error("Bad action")
    commit()
    return jsonify({"ok": True})


def month_arg():
    m = request.args.get("month") or today()[:7]
    return m if re.match(r"^\d{4}-\d{2}$", m) else today()[:7]


@bp.get("/attendance/month")
@login_required
def att_month():
    m = month_arg()
    out = []
    for s in visible_staff():
        recs = rows("SELECT * FROM attendance WHERE staff_id=? AND substr(date,1,7)=? ORDER BY date", (s["id"], m))
        hrs = 0.0
        for r in recs:
            if r["in_at"]:
                end = r["out_at"] or (now() if r["date"] == today() else r["in_at"])
                try:
                    hrs += max(0, (datetime.strptime(end, "%Y-%m-%d %H:%M:%S") - datetime.strptime(r["in_at"], "%Y-%m-%d %H:%M:%S")).total_seconds() / 3600)
                except ValueError:
                    pass
        out.append({"id": s["id"], "name": s["name"], "task": s["task"],
                    "present": sum(1 for r in recs if r["status"] in ("in", "out")),
                    "leave": sum(1 for r in recs if r["status"] == "leave"),
                    "absent": sum(1 for r in recs if r["status"] == "absent"),
                    "hours": round(hrs, 1), "days": {r["date"][8:10]: r["status"] for r in recs}})
    return jsonify({"ok": True, "month": m, "staff": out})


@bp.get("/salaries")
@roles("owner", "manager")
def salaries():
    m = month_arg()
    out, tot, paid_t = [], 0, 0
    for s in visible_staff():
        paid = row("SELECT COALESCE(SUM(amount),0) p FROM salary_payments WHERE staff_id=? AND month=?", (s["id"], m))["p"]
        present = row("SELECT COUNT(*) c FROM attendance WHERE staff_id=? AND substr(date,1,7)=? AND status IN ('in','out')", (s["id"], m))["c"]
        tot += s["salary"]; paid_t += paid
        out.append({"id": s["id"], "name": s["name"], "task": s["task"], "salary": s["salary"], "present": present,
                    "paid": round(paid, 2), "left": round(max(s["salary"] - paid, 0), 2)})
    return jsonify({"ok": True, "month": m, "staff": out, "total": round(tot, 2), "paid": round(paid_t, 2),
                    "left": round(sum(x["left"] for x in out), 2)})


@bp.post("/salaries/pay")
@roles("owner", "manager")
def salary_pay():
    d = request.get_json(silent=True) or {}
    s = row("SELECT * FROM staff WHERE id=? AND branch_id=?", (intval(d.get("staff_id")), branch_id()))
    amt = money(d.get("amount"))
    m = d.get("month") if re.match(r"^\d{4}-\d{2}$", d.get("month") or "") else today()[:7]
    if not s or amt <= 0:
        return api_error("Enter the amount paid")
    run("INSERT INTO salary_payments(staff_id,month,amount,note,created_at) VALUES(?,?,?,?,?)", (s["id"], m, amt, clean(d.get("note"), 100), now()))
    note = "Salary — %s (%s)%s" % (s["name"], m, (" · " + clean(d.get("note"), 100)) if d.get("note") else "")
    run("INSERT INTO expenses(branch_id,date,category,amount,note,created_at) VALUES(?,?,?,?,?,?)",
        (branch_id(), today(), "Salaries", amt, note, now()))
    commit()
    return jsonify({"ok": True})


# ================================================================ team
@bp.get("/team")
@roles("owner")
def team_list():
    return jsonify({"ok": True, "users": rows(
        "SELECT id,name,email,role,active FROM users WHERE branch_id=? OR branch_id IS NULL ORDER BY id", (branch_id(),))})


@bp.post("/team")
@roles("owner")
def team_add():
    d = request.get_json(silent=True) or {}
    nm, em, pw = clean(d.get("name"), 60), clean(d.get("email"), 120).lower(), d.get("password") or ""
    if not nm or not em:
        return api_error("Enter a name and a login ID / email")
    if len(pw) < 6:
        return api_error("Password needs at least 6 characters")
    role = d.get("role")
    if role not in ("waiter", "kitchen", "manager"):
        return api_error("Choose a role")
    if row("SELECT 1 FROM users WHERE email=?", (em,)):
        return api_error("This login ID is already used")
    run("INSERT INTO users(name,email,password_hash,role,active,branch_id,created_at) VALUES(?,?,?,?,?,?,?)",
        (nm, em, generate_password_hash(pw, method="pbkdf2:sha256"), role, 1, branch_id(), now()))
    commit()
    return jsonify({"ok": True})


@bp.put("/team/<int:uid>")
@roles("owner")
def team_edit(uid):
    d = request.get_json(silent=True) or {}
    u = row("SELECT * FROM users WHERE id=?", (uid,))
    if not u:
        return api_error("Not found", 404)
    if u["role"] == "owner" and (d.get("role") or d.get("active") is not None):
        return api_error("The owner account can't be changed here")
    if "role" in d and d["role"] in ("waiter", "kitchen", "manager"):
        run("UPDATE users SET role=? WHERE id=?", (d["role"], uid))
    if "active" in d:
        run("UPDATE users SET active=? WHERE id=?", (1 if d["active"] else 0, uid))
    if d.get("password"):
        if len(d["password"]) < 6:
            return api_error("Password needs at least 6 characters")
        run("UPDATE users SET password_hash=? WHERE id=?", (generate_password_hash(d["password"], method="pbkdf2:sha256"), uid))
    if d.get("name"):
        run("UPDATE users SET name=? WHERE id=?", (clean(d["name"], 60), uid))
    commit()
    return jsonify({"ok": True})


@bp.delete("/team/<int:uid>")
@roles("owner")
def team_del(uid):
    u = row("SELECT * FROM users WHERE id=?", (uid,))
    if not u or u["role"] == "owner":
        return api_error("This account can't be deleted")
    run("UPDATE staff SET user_id=NULL WHERE user_id=?", (uid,))
    run("DELETE FROM users WHERE id=?", (uid,))
    commit()
    return jsonify({"ok": True})


# ================================================================ branches
@bp.get("/branches")
@roles("owner")
def branches_list():
    td = today()
    out = []
    for b in rows("SELECT * FROM branches ORDER BY id"):
        s = row("SELECT COUNT(*) n, COALESCE(SUM(total),0) t FROM orders WHERE branch_id=? AND pay_status IN ('paid','due') "
                "AND merged_into IS NULL AND substr(paid_at,1,10)=?", (b["id"], td))
        a = row("SELECT COUNT(*) n, COALESCE(SUM(total),0) t FROM orders WHERE branch_id=? AND pay_status='open' AND status!='cancelled' AND merged_into IS NULL", (b["id"],))
        b.update({"sales": round(s["t"], 2), "bills": s["n"], "active": a["n"], "unpaid": round(a["t"], 2),
                  "logo": get_settings(b["id"])["logo"], "current": b["id"] == branch_id()})
        out.append(b)
    return jsonify({"ok": True, "branches": out, "total_sales": round(sum(b["sales"] for b in out), 2)})


@bp.post("/branches")
@roles("owner")
def branch_new():
    d = request.get_json(silent=True) or {}
    nm = clean(d.get("name"), 60)
    if not nm:
        return api_error("Enter the branch name")
    src = 1 if row("SELECT 1 FROM branches WHERE id=1") else rows("SELECT id FROM branches ORDER BY id LIMIT 1")[0]["id"]
    slug = "shop-" + secrets.token_hex(2)
    nb = run("INSERT INTO branches(name,address,phone,slug,created_at) VALUES(?,?,?,?,?)",
             (nm, clean(d.get("address"), 200), clean(d.get("phone"), 30), slug, now()))
    for k, v in get_settings(src).items():
        set_setting(k, v, nb)
    set_setting("name", nm, nb)
    if d.get("address"):
        set_setting("address", clean(d["address"], 200), nb)
    if d.get("phone"):
        set_setting("phone", clean(d["phone"], 30), nb)
    smap, imap = {}, {}
    for s in rows("SELECT * FROM sections WHERE branch_id=?", (src,)):
        smap[s["id"]] = run("INSERT INTO sections(branch_id,name,name_bn,sort) VALUES(?,?,?,?)", (nb, s["name"], s["name_bn"], s["sort"]))
    for i in rows("SELECT * FROM ingredients WHERE branch_id=?", (src,)):
        imap[i["id"]] = run("INSERT INTO ingredients(branch_id,name,unit,stock,low,cost) VALUES(?,?,?,0,?,?)",
                            (nb, i["name"], i["unit"], i["low"], i["cost"]))
    for dsh in rows("SELECT * FROM dishes WHERE branch_id=?", (src,)):
        nd = run("INSERT INTO dishes(branch_id,section_id,name,name_bn,price,cost,description,description_bn,image,available,sort) "
                 "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                 (nb, smap.get(dsh["section_id"]), dsh["name"], dsh["name_bn"], dsh["price"], dsh["cost"], dsh["description"],
                  dsh["description_bn"], dsh["image"], 1, dsh["sort"]))
        for r in rows("SELECT * FROM recipes WHERE dish_id=?", (dsh["id"],)):
            if r["ingredient_id"] in imap:
                run("INSERT INTO recipes(dish_id,ingredient_id,qty) VALUES(?,?,?)", (nd, imap[r["ingredient_id"]], r["qty"]))
    for h in rows("SELECT * FROM happy_hours WHERE branch_id=?", (src,)):
        run("INSERT INTO happy_hours(branch_id,name,discount,start,end,days,sections) VALUES(?,?,?,?,?,?,?)",
            (nb, h["name"], h["discount"], h["start"], h["end"], h["days"], ""))
    commit()
    return jsonify({"ok": True, "id": nb})


@bp.post("/branches/switch")
@roles("owner")
def branch_switch():
    d = request.get_json(silent=True) or {}
    b = row("SELECT id FROM branches WHERE id=?", (intval(d.get("id")),))
    if not b:
        return api_error("Branch not found", 404)
    session["branch_id"] = b["id"]
    return jsonify({"ok": True})


# ================================================================ guests / coupons
@bp.get("/guests")
@roles("owner", "manager")
def guests_list():
    f, q = request.args.get("filter", "all"), clean(request.args.get("q"), 40)
    allg = rows("SELECT * FROM guests ORDER BY COALESCE(last_visit,created_at) DESC")
    td = datetime.strptime(today(), "%Y-%m-%d")

    def days_ago(g_):
        if not g_["last_visit"]:
            return 9999
        return (td - datetime.strptime(g_["last_visit"][:10], "%Y-%m-%d")).days
    out = []
    for g_ in allg:
        if q and q.lower() not in (g_["name"] or "").lower() and q not in g_["mobile"]:
            continue
        if f == "regular" and g_["visits"] < 5:
            continue
        if f == "recent" and days_ago(g_) > 30:
            continue
        if f == "away" and not (g_["visits"] > 0 and days_ago(g_) >= 60):
            continue
        if f == "points" and g_["points"] <= 0:
            continue
        out.append(g_)
    return jsonify({"ok": True, "guests": out[:500], "total": len(allg), "shown": len(out),
                    "points_held": sum(g_["points"] for g_ in allg)})


@bp.get("/guests/export.csv")
@roles("owner", "manager")
def guests_csv():
    return csv_response("guests.csv", ["Name", "Mobile", "Visits", "Spent", "Points", "Last visit"],
                        [[g_["name"], g_["mobile"], g_["visits"], g_["spent"], g_["points"], g_["last_visit"] or ""]
                         for g_ in rows("SELECT * FROM guests ORDER BY id")])


@bp.get("/coupons")
@roles("owner", "manager")
def coupons_list():
    return jsonify({"ok": True, "coupons": rows("SELECT * FROM coupons ORDER BY id DESC")})


@bp.post("/coupons")
@roles("owner", "manager")
def coupon_add():
    d = request.get_json(silent=True) or {}
    code = re.sub(r"[^A-Za-z0-9_-]", "", clean(d.get("code"), 30)).upper()
    typ = "flat" if d.get("type") == "flat" else "pct"
    val = money(d.get("value"))
    if not code or val <= 0 or (typ == "pct" and val > 100):
        return api_error("Enter a code and a valid value")
    if row("SELECT 1 FROM coupons WHERE code=?", (code,)):
        return api_error("This code already exists")
    run("INSERT INTO coupons(code,type,value,min_bill,expires,active) VALUES(?,?,?,?,?,1)",
        (code, typ, val, max(0, money(d.get("min_bill"))), clean(d.get("expires"), 10)))
    commit()
    return jsonify({"ok": True})


@bp.put("/coupons/<int:cid>")
@roles("owner", "manager")
def coupon_toggle(cid):
    d = request.get_json(silent=True) or {}
    run("UPDATE coupons SET active=? WHERE id=?", (1 if d.get("active") else 0, cid))
    commit()
    return jsonify({"ok": True})


@bp.delete("/coupons/<int:cid>")
@roles("owner", "manager")
def coupon_del(cid):
    run("DELETE FROM coupons WHERE id=?", (cid,))
    commit()
    return jsonify({"ok": True})


# ================================================================ ratings
@bp.get("/ratings")
@roles("owner", "manager")
def ratings():
    since = (dbm.now_local() - timedelta(days=30)).strftime("%Y-%m-%d")
    rs = rows("SELECT * FROM ratings WHERE branch_id=? AND substr(created_at,1,10)>=? ORDER BY id DESC", (branch_id(), since))
    n = len(rs)
    avg = lambda k: round(sum(r[k] for r in rs) / n, 1) if n else None  # noqa
    dist = {i: 0 for i in range(1, 6)}
    for r in rs:
        dist[max(1, min(5, int(round((r["dishes"] + r["service"]) / 2.0))))] += 1
    return jsonify({"ok": True, "count": n, "dishes": avg("dishes"), "service": avg("service"),
                    "overall": round(sum((r["dishes"] + r["service"]) / 2.0 for r in rs) / n, 1) if n else None,
                    "dist": dist, "recent": rs[:30]})


# ================================================================ settings / website
SETTING_KEYS = [k for k in dbm.DEFAULT_SETTINGS if k not in ("logo", "cover_image")]
BOOLS = ("qr_orders", "daily_email", "online_orders", "delivers", "bookings_on", "whatsapp_on")


@bp.put("/settings")
@roles("owner", "manager")
def settings_put():
    d = request.get_json(silent=True) or {}
    for k, v in d.items():
        if k not in SETTING_KEYS:
            continue
        if k in BOOLS:
            v = "1" if v in (True, 1, "1", "true") else "0"
        elif k in ("vat_pct", "service_pct"):
            v = str(max(0, min(num(v), 100)))
        elif k in ("delivery_charge", "min_online", "points_per_100", "point_value"):
            v = str(max(0, num(v)))
        elif k == "book_style":
            v = v if v in ("classic", "noir", "garden") else "classic"
        elif k == "cover_color":
            v = v if re.match(r"^#[0-9a-fA-F]{6}$", str(v)) else "#125438"
        elif k == "wifi_sec":
            v = v if v in ("WPA", "WEP", "nopass") else "WPA"
        else:
            v = clean(v, 600)
        set_setting(k, v)
        if k == "name" and v:
            run("UPDATE branches SET name=? WHERE id=?", (v, branch_id()))
        if k == "address":
            run("UPDATE branches SET address=? WHERE id=?", (v, branch_id()))
        if k == "phone":
            run("UPDATE branches SET phone=? WHERE id=?", (v, branch_id()))
    commit()
    return jsonify({"ok": True, "settings": get_settings()})


@bp.post("/settings/upload")
@roles("owner", "manager")
def settings_upload():
    field = request.form.get("field")
    if field not in ("logo", "cover_image"):
        return api_error("Bad field")
    if request.form.get("remove"):
        set_setting(field, "")
        commit()
        return jsonify({"ok": True, "url": ""})
    p = save_upload(request.files.get("file"))
    if not p:
        return api_error("Choose a PNG, JPG, WEBP or GIF image")
    set_setting(field, p)
    commit()
    return jsonify({"ok": True, "url": p})


@bp.get("/happy")
@roles("owner", "manager")
def happy_list():
    return jsonify({"ok": True, "items": rows("SELECT * FROM happy_hours WHERE branch_id=? ORDER BY id", (branch_id(),)),
                    "sections": rows("SELECT id,name FROM sections WHERE branch_id=? ORDER BY sort,id", (branch_id(),))})


@bp.post("/happy")
@roles("owner", "manager")
def happy_add():
    d = request.get_json(silent=True) or {}
    nm, disc = clean(d.get("name"), 60), num(d.get("discount"))
    if not nm or disc <= 0 or disc > 100:
        return api_error("Enter a name and a discount between 1 and 100")
    days = ",".join(str(i) for i in sorted({intval(x) for x in (d.get("days") or []) if 0 <= intval(x) <= 6}))
    secs = ",".join(str(intval(x)) for x in (d.get("sections") or []))
    run("INSERT INTO happy_hours(branch_id,name,discount,start,end,days,sections) VALUES(?,?,?,?,?,?,?)",
        (branch_id(), nm, disc, clean(d.get("start"), 5) or "15:00", clean(d.get("end"), 5) or "18:00", days, secs))
    commit()
    return jsonify({"ok": True})


@bp.delete("/happy/<int:hid>")
@roles("owner", "manager")
def happy_del(hid):
    run("DELETE FROM happy_hours WHERE id=? AND branch_id=?", (hid, branch_id()))
    commit()
    return jsonify({"ok": True})


@bp.post("/website/slug")
@roles("owner", "manager")
def website_slug():
    d = request.get_json(silent=True) or {}
    slug = re.sub(r"[^a-z0-9-]", "", clean(d.get("slug"), 40).lower().replace(" ", "-")).strip("-")
    if len(slug) < 3:
        return api_error("Use at least 3 letters or numbers")
    if row("SELECT 1 FROM branches WHERE slug=? AND id!=?", (slug, branch_id())):
        return api_error("This link name is taken — try another")
    run("UPDATE branches SET slug=? WHERE id=?", (slug, branch_id()))
    commit()
    return jsonify({"ok": True, "slug": slug})


@bp.post("/website/domain")
@roles("owner", "manager")
def website_domain():
    d = request.get_json(silent=True) or {}
    dom = clean(d.get("domain"), 100).lower().replace("https://", "").replace("http://", "").strip("/")
    if dom and not re.match(r"^[a-z0-9.-]+\.[a-z]{2,}$", dom):
        return api_error("Enter a domain like www.ghoroa.com")
    if dom and row("SELECT 1 FROM branches WHERE custom_domain=? AND id!=?", (dom, branch_id())):
        return api_error("This domain is already used by another branch")
    run("UPDATE branches SET custom_domain=? WHERE id=?", (dom, branch_id()))
    commit()
    return jsonify({"ok": True, "domain": dom})
