"""Database layer: paths, connection, schema, seed data.

All paths are resolved from this file's location so WSGI on PythonAnywhere
never depends on the current working directory.
"""
import os
import secrets
import sqlite3
from datetime import datetime, timedelta

from werkzeug.security import generate_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
UPLOAD_DIR = os.path.join(BASE_DIR, "static", "uploads")
DB_PATH = os.path.join(DATA_DIR, "restaurant.db")

# Server clock is UTC on PythonAnywhere. Bangladesh = UTC+6 = 360 minutes.
TZ_OFFSET_MIN = int(os.environ.get("TZ_OFFSET_MIN", "360"))

DEFAULT_SETTINGS = {
    "name": "Ghoroa Restaurant",
    "intro": "",
    "cover_color": "#125438",
    "cover_image": "",
    "logo": "",
    "about": "",
    "cuisine": "বাংলা · বিরিয়ানি · চাইনিজ · ফাস্ট ফুড · থাই · কাবাব · মিষ্টি · ক্যাফে",
    "hours": "",
    "phone": "",
    "address": "",
    "book_style": "classic",
    "vat_pct": "0",
    "service_pct": "0",
    "qr_orders": "1",
    "daily_email": "0",
    "daily_email_to": "",
    "pay_bkash": "",
    "pay_nagad": "",
    "pay_bank": "",
    "online_orders": "0",
    "delivers": "0",
    "delivery_charge": "0",
    "min_online": "0",
    "bookings_on": "0",
    "points_per_100": "0",
    "point_value": "1",
    "wifi_ssid": "",
    "wifi_pass": "",
    "wifi_sec": "WPA",
    "whatsapp_on": "1",
    "whatsapp_number": "",
}

SCHEMA = """
CREATE TABLE IF NOT EXISTS branches(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, address TEXT DEFAULT '', phone TEXT DEFAULT '',
  slug TEXT UNIQUE NOT NULL, custom_domain TEXT DEFAULT '',
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  role TEXT NOT NULL, active INTEGER DEFAULT 1, branch_id INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS settings(
  branch_id INTEGER NOT NULL, key TEXT NOT NULL, value TEXT,
  PRIMARY KEY(branch_id, key)
);
CREATE TABLE IF NOT EXISTS sections(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL,
  name TEXT NOT NULL, name_bn TEXT DEFAULT '', sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS dishes(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL,
  section_id INTEGER, name TEXT NOT NULL, name_bn TEXT DEFAULT '',
  price REAL DEFAULT 0, cost REAL DEFAULT 0, description TEXT DEFAULT '',
  description_bn TEXT DEFAULT '', image TEXT DEFAULT '',
  available INTEGER DEFAULT 1, sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS dtables(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL,
  name TEXT NOT NULL, seats INTEGER DEFAULT 4, token TEXT UNIQUE NOT NULL,
  sort INTEGER DEFAULT 0, call_waiter INTEGER DEFAULT 0, call_bill INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS guests(
  id INTEGER PRIMARY KEY AUTOINCREMENT, mobile TEXT UNIQUE NOT NULL,
  name TEXT DEFAULT '', visits INTEGER DEFAULT 0, spent REAL DEFAULT 0,
  points INTEGER DEFAULT 0, last_visit TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS coupons(
  id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL,
  type TEXT DEFAULT 'pct', value REAL DEFAULT 0, min_bill REAL DEFAULT 0,
  expires TEXT DEFAULT '', active INTEGER DEFAULT 1, used INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS orders(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL,
  public_id TEXT, client_uuid TEXT UNIQUE, ticket_no INTEGER DEFAULT 0,
  type TEXT DEFAULT 'dine', source TEXT DEFAULT 'counter', channel TEXT DEFAULT 'staff',
  table_id INTEGER, guest_name TEXT DEFAULT '', guest_mobile TEXT DEFAULT '',
  address TEXT DEFAULT '', delivery_charge REAL DEFAULT 0, note TEXT DEFAULT '',
  status TEXT DEFAULT 'new', pay_status TEXT DEFAULT 'open',
  subtotal REAL DEFAULT 0, discount REAL DEFAULT 0, coupon_code TEXT DEFAULT '',
  coupon_amt REAL DEFAULT 0, points_used INTEGER DEFAULT 0, points_amt REAL DEFAULT 0,
  service REAL DEFAULT 0, vat REAL DEFAULT 0, total REAL DEFAULT 0,
  pay_method TEXT DEFAULT '', cash_received REAL DEFAULT 0,
  merged_into INTEGER, device_no INTEGER DEFAULT 0, rated INTEGER DEFAULT 0,
  created_at TEXT, accepted_at TEXT, ready_at TEXT, served_at TEXT, paid_at TEXT,
  created_by TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS ix_orders_branch ON orders(branch_id, pay_status, status);
CREATE INDEX IF NOT EXISTS ix_orders_created ON orders(branch_id, created_at);
CREATE TABLE IF NOT EXISTS order_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL,
  dish_id INTEGER, name TEXT, name_bn TEXT DEFAULT '', price REAL DEFAULT 0,
  orig_price REAL DEFAULT 0, qty INTEGER DEFAULT 1, cost REAL DEFAULT 0,
  done INTEGER DEFAULT 0, stock_done INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_items_order ON order_items(order_id);
CREATE TABLE IF NOT EXISTS notifications(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL,
  kind TEXT, title TEXT, body TEXT DEFAULT '', ref_type TEXT DEFAULT '',
  ref_id INTEGER DEFAULT 0, seen INTEGER DEFAULT 0, created_at TEXT
);
CREATE TABLE IF NOT EXISTS ingredients(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL,
  name TEXT NOT NULL, unit TEXT DEFAULT 'kg', stock REAL DEFAULT 0,
  low REAL DEFAULT 0, cost REAL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS recipes(
  dish_id INTEGER NOT NULL, ingredient_id INTEGER NOT NULL, qty REAL DEFAULT 0,
  PRIMARY KEY(dish_id, ingredient_id)
);
CREATE TABLE IF NOT EXISTS stock_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL,
  ingredient_id INTEGER NOT NULL, kind TEXT, delta REAL DEFAULT 0,
  note TEXT DEFAULT '', order_id INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS expenses(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL,
  date TEXT, category TEXT, amount REAL DEFAULT 0, note TEXT DEFAULT '',
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS cash_closings(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL,
  created_at TEXT, start_float REAL DEFAULT 0, cash_sales REAL DEFAULT 0,
  cash_bills INTEGER DEFAULT 0, expected REAL DEFAULT 0, counted REAL DEFAULT 0,
  paid_out REAL DEFAULT 0, left_next REAL DEFAULT 0, diff REAL DEFAULT 0,
  note TEXT DEFAULT '', closed_by TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS drawer_events(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER, who TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS bookings(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL,
  name TEXT, phone TEXT, email TEXT DEFAULT '', date TEXT, time TEXT,
  party INTEGER DEFAULT 2, table_id INTEGER, notes TEXT DEFAULT '',
  status TEXT DEFAULT 'pending', source TEXT DEFAULT 'phone', created_at TEXT
);
CREATE TABLE IF NOT EXISTS staff(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL,
  name TEXT NOT NULL, mobile TEXT DEFAULT '', task TEXT DEFAULT '',
  salary REAL DEFAULT 0, user_id INTEGER
);
CREATE TABLE IF NOT EXISTS attendance(
  id INTEGER PRIMARY KEY AUTOINCREMENT, staff_id INTEGER NOT NULL, date TEXT NOT NULL,
  status TEXT, in_at TEXT, out_at TEXT, UNIQUE(staff_id, date)
);
CREATE TABLE IF NOT EXISTS salary_payments(
  id INTEGER PRIMARY KEY AUTOINCREMENT, staff_id INTEGER NOT NULL, month TEXT,
  amount REAL DEFAULT 0, note TEXT DEFAULT '', created_at TEXT
);
CREATE TABLE IF NOT EXISTS ratings(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL, order_id INTEGER,
  dishes INTEGER DEFAULT 0, service INTEGER DEFAULT 0, comment TEXT DEFAULT '',
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS happy_hours(
  id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL,
  name TEXT, discount REAL DEFAULT 0, start TEXT, end TEXT,
  days TEXT DEFAULT '', sections TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS processed_ops(
  op_id TEXT PRIMARY KEY, created_at TEXT
);
"""


def now_local():
    return datetime.utcnow() + timedelta(minutes=TZ_OFFSET_MIN)


def ts(dt=None):
    return (dt or now_local()).strftime("%Y-%m-%d %H:%M:%S")


def connect():
    os.makedirs(DATA_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=OFF")
    return conn


def new_token(n=6):
    return secrets.token_urlsafe(n).replace("-", "x").replace("_", "y")[:8].lower()


def init_db():
    os.makedirs(DATA_DIR, exist_ok=True)
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    conn = connect()
    conn.executescript(SCHEMA)
    row = conn.execute("SELECT COUNT(*) c FROM branches").fetchone()
    if row["c"] == 0:
        now = ts()
        slug = "shop-" + secrets.token_hex(2)
        cur = conn.execute(
            "INSERT INTO branches(name,address,phone,slug,created_at) VALUES(?,?,?,?,?)",
            ("Ghoroa Restaurant", "", "", slug, now),
        )
        bid = cur.lastrowid
        for k, v in DEFAULT_SETTINGS.items():
            conn.execute("INSERT INTO settings(branch_id,key,value) VALUES(?,?,?)", (bid, k, v))
        conn.execute(
            "INSERT INTO users(name,email,password_hash,role,active,branch_id,created_at) VALUES(?,?,?,?,?,?,?)",
            ("Owner", "admin@ghorua.com", generate_password_hash("admin123", method="pbkdf2:sha256"),
             "owner", 1, None, now),
        )
        for i in range(1, 7):
            conn.execute(
                "INSERT INTO dtables(branch_id,name,seats,token,sort) VALUES(?,?,?,?,?)",
                (bid, str(i), 4, new_token(), i),
            )
        from seed_menu import seed_menu
        seed_menu(conn, bid)
    conn.commit()
    conn.close()
