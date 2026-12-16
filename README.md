# Restaurant System — Management, QR Flip-Book Menu, Kitchen Display & POS (v2)

One small Flask app: live floor, kitchen display (KDS), POS billing with 80mm/58mm thermal print, tables & QR ordering, stock & recipes, accounts, staff, branches, coupons, ratings, offline mode — and a customer flip-book menu. No paid plans, no locked features. No Node, no build step.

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
- **Offline mode:** orders taken without internet are queued on the device and sync when it is back.
- **Daily e-mail:** Tasks tab → schedule `python3 /home/<username>/ghoroa/daily_summary.py` (needs SMTP env vars).
- **Roles:** owner (all), manager (all except accounts/team/branches), waiter, kitchen — enforced on the server.
