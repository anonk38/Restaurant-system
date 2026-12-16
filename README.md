# Restaurant System — Management, QR Flip-Book Menu, Kitchen Display & POS
**Current version: 2.2**

One small Flask app: live floor, kitchen display (KDS), POS billing with 80mm/58mm thermal print, tables & QR ordering, stock & recipes, accounts, staff, branches, coupons, ratings, offline mode — and a customer flip-book menu. No paid plans, no locked features. No Node, no build step.

## What's new — version history
**Version 2.2** (latest) — table booking now really reserves the table
- Table cards (Tables & QR) show a dashed amber **"Booked 7:30 PM · Rafi"** tag for bookings in the next 2 hours, so nobody gives that table away. Tapping the table shows the guest's name, phone and party size.
- Live floor shows a **"Bookings coming up"** box with every pending/confirmed booking due soon (and which ones still have no table assigned or wait for your OK).
- A bell notification **"Booking soon"** arrives 30 minutes before a confirmed booking.
- **Double-booking protection:** a table cannot be given to two bookings within 90 minutes of each other.
- Customer menu: after booking a table, the guest's name and mobile are remembered, so the order form is pre-filled.
- Files changed: `routes_ops.py`, `static/js/views1.js`, `static/js/book.js`, `static/css/app.css`, `README.md`.

**Version 2.1**
- Added `menu-import/Restaurant-System-Menu-Import.csv`: the full menu (122 dishes, 10 categories, English + Bangla, prices and food cost) ready for *Dashboard → Menu → Upload File*. Uploading twice is safe — duplicates are skipped.
- README rewritten with this version history and clearer update steps.
- No code changes: you only need to add the new CSV file and the README to GitHub.

**Version 2**
- New `seed_menu.py`: a ready-made menu of 122 dishes (Starters, Soups & salads, Rice & biryani, Fish & meat, Bhorta & vegetables, Bread & kebab, Chinese, Fast food, Drinks, Sweets) with Bangla names and prices, loaded automatically when the database is first created.
- `db.py` updated to load that menu on first run.
- Project renamed to **Restaurant System**.

**Version 1**
- First full release: live floor, kitchen display, tables & QR ordering, POS billing with 80mm/58mm printing, order book, bookings, cash closing, menu, stock & recipes, accounts, staff & attendance, team, branches, guests & coupons, ratings, website & domain, settings, offline mode, video guide, and the customer flip-book menu (`/s/<name>`, `/t/<token>`). English / বাংলা, no paywalls, role-based access.

## How to update to a new version
1. Unzip the new `Restaurant-System-vX.zip`. The version history above tells you which files changed.
2. Upload only the changed files to GitHub (or everything — it is safe).
3. PythonAnywhere → Bash: `cd restaurant-system && git pull` → Web tab → **Reload**.
4. Your data (`data/restaurant.db`) is never touched by an update.

## Project tree
```
ghoroa/
├── app.py              # Flask app, login, security headers, page routes
├── wsgi.py             # PythonAnywhere entry point
├── db.py               # SQLite schema + first-run seed
├── helpers.py          # billing math, stock, auth/RBAC helpers
├── routes_ops.py       # orders, tables, kitchen, cash (API)
├── routes_biz.py       # menu, stock, accounts, staff, team, settings (API)
├── routes_public.py    # customer menu / QR ordering (API)
├── seed_menu.py        # 122 default dishes (10 sections, English + Bangla) loaded on first run
├── menu-import/        # ready-to-upload menu CSV (Dashboard → Menu → Upload File)
├── daily_summary.py    # optional e-mail summary (scheduled task)
├── requirements.txt    # Flask, Werkzeug
├── templates/          # base.html, login.html, menu_book.html, error.html
├── static/             # css/, js/ (core, views1-3, qr, book, boot), sw.js, icon.svg, uploads/
└── data/               # restaurant.db + secret.key are created here (git-ignored)
```

## Run on your computer
```
pip install -r requirements.txt
python app.py        # http://127.0.0.1:5000
```
The first run also loads a ready-made menu of 122 dishes with Bangla names and prices (edit anytime in *Menu*).
First login: **admin@ghorua.com / admin123** — change it in *Team* straight away.

## Deploy on PythonAnywhere (beginner steps)
1. **GitHub:** create a repo, then in this folder: `git init && git add . && git commit -m "first" && git branch -M main && git remote add origin <your-repo-url> && git push -u origin main`.
2. **PythonAnywhere:** sign up, open **Consoles → Bash** and run:
   ```
   git clone <your-repo-url> ghoroa
   cd ghoroa
   pip3 install --user -r requirements.txt
   ```
3. **Web tab → Add a new web app →** *Manual configuration* → pick Python 3.10+.
4. Set **Source code** and **Working directory** to `/home/<username>/ghoroa`.
5. Click the **WSGI configuration file** link, delete everything and paste:
   ```python
   import sys
   path = '/home/<username>/ghoroa'
   if path not in sys.path:
       sys.path.insert(0, path)
   from wsgi import application
   ```
6. **Static files:** URL `/static/` → Directory `/home/<username>/ghoroa/static`.
7. Press **Reload**. Open `https://<username>.pythonanywhere.com`. Log in with the first-login details above and change the password.
8. Updating later: Bash → `cd ghoroa && git pull` → Web tab → Reload.

Notes: the database (`data/restaurant.db`) and secret key stay on the server and are never pushed. HTTPS cookies switch on automatically on PythonAnywhere.

## Optional settings (Web tab → Environment variables, or edit the WSGI file)
| Name | Meaning |
|---|---|
| `SECRET_KEY` | Fixed session key (otherwise auto-created in `data/secret.key`) |
| `TZ_OFFSET_MIN` | Minutes from UTC; default `360` (Bangladesh) |
| `COOKIE_SECURE=1` | Force Secure cookies on other hosts |

## Using it
- **Tables & QR:** print each table's QR; guests scan, browse the flip-book, order, call the waiter, track status, rate.
- **Website & domain:** shows the public link `/s/<name>`, the view-only link `?view=1`, and the custom-domain steps (CNAME to your host).
- **Printing:** Settings → paper 80mm or 58mm. Bills and kitchen slips print through the browser dialog.
- **Table booking:** take phone bookings in *Table bookings* (or confirm online requests) and **assign a table**. Reserved tables show a Booked tag on Tables & QR and a reminder appears 30 minutes before. When the guest arrives press **Seated**. Bookings do not lock the QR menu — the waiter decides.
- **Offline mode:** orders taken without internet are queued on the device and sync when it is back.
- **Daily e-mail:** Tasks tab → schedule `python3 /home/<username>/ghoroa/daily_summary.py` (needs SMTP env vars).
- **Roles:** owner (all), manager (all except accounts/team/branches), waiter, kitchen — enforced on the server.
