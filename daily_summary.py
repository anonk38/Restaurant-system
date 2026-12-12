"""Optional: emails today's sales summary. Run it as a PythonAnywhere *Scheduled task* (e.g. daily 22:00 UTC+6 = 16:00 UTC).
Set env vars SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and use the owner's e-mail as the recipient."""
import os, smtplib, sqlite3, ssl
from email.message import EmailMessage
from datetime import datetime, timedelta

BASE = os.path.dirname(os.path.abspath(__file__))
off = int(os.environ.get("TZ_OFFSET_MIN", "360"))
day = (datetime.utcnow() + timedelta(minutes=off)).strftime("%Y-%m-%d")
db = sqlite3.connect(os.path.join(BASE, "data", "restaurant.db")); db.row_factory = sqlite3.Row
owner = db.execute("SELECT email FROM users WHERE role='owner' ORDER BY id LIMIT 1").fetchone()
r = db.execute("SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE pay_status='paid' AND substr(paid_at,1,10)=?", (day,)).fetchone()
body = "Daily summary %s\nPaid bills: %d\nSales: %.2f\n" % (day, r["n"], r["s"])
if not (owner and os.environ.get("SMTP_HOST")):
    print(body); raise SystemExit
m = EmailMessage(); m["Subject"] = "Daily summary " + day; m["From"] = os.environ.get("SMTP_USER", owner["email"]); m["To"] = owner["email"]; m.set_content(body)
with smtplib.SMTP(os.environ["SMTP_HOST"], int(os.environ.get("SMTP_PORT", "587"))) as s:
    s.starttls(context=ssl.create_default_context()); s.login(os.environ["SMTP_USER"], os.environ["SMTP_PASS"]); s.send_message(m)
