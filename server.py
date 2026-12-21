from datetime import timedelta
from getpass import getpass
import json
import os
from pathlib import Path
import secrets
import sqlite3

from flask import Flask, abort, redirect, render_template, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

ROOT = Path(__file__).resolve().parent
app = Flask(__name__, static_folder=None)
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax",
                  SESSION_COOKIE_SECURE=os.environ.get("HTTPS_ONLY") == "1",
                  PERMANENT_SESSION_LIFETIME=timedelta(hours=8))
STORE = Path(os.environ.get("STITCHWORKS_ACCOUNT_DIR", ROOT))
STORE.mkdir(mode=0o700, parents=True, exist_ok=True)
with sqlite3.connect(STORE / "account.sqlite3") as db:
    db.execute("CREATE TABLE IF NOT EXISTS owner (id INTEGER PRIMARY KEY, username TEXT, password_hash TEXT)")
    db.execute("CREATE TABLE IF NOT EXISTS config (id INTEGER PRIMARY KEY, secret TEXT)")
    db.execute("INSERT OR IGNORE INTO config VALUES (1, ?)", (secrets.token_hex(32),))
    db.execute("CREATE TABLE IF NOT EXISTS shop_profile (id INTEGER PRIMARY KEY, details TEXT NOT NULL)")
    app.secret_key = db.execute("SELECT secret FROM config WHERE id=1").fetchone()[0]


def owner():
    with sqlite3.connect(STORE / "account.sqlite3") as db:
        return db.execute("SELECT username, password_hash FROM owner WHERE id=1").fetchone()


@app.after_request
def prevent_private_cache(response):
    if response.mimetype == "text/html" or response.status_code in (302, 303):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.route("/login", methods=["GET", "POST"])
def login():
    if session.get("owner"):
        return redirect("/")
    error = None
    if request.method == "POST":
        if not session.get("csrf") or request.form.get("csrf") != session["csrf"]:
            abort(400)
        account = owner()
        if account and check_password_hash(account[1], request.form.get("password", "")) and request.form.get("username", "").strip() == account[0]:
            session.clear()
            session.update(owner=True, csrf=secrets.token_urlsafe(32))
            session.permanent = True
            return redirect("/", 303)
        error = "Check your username and password."
    session.setdefault("csrf", secrets.token_urlsafe(32))
    return render_template("login.html", error=error)


@app.get("/")
@app.get("/index.html")
def dashboard():
    if not session.get("owner"):
        return redirect("/login")
    profile = saved_profile()
    if not profile:
        return redirect("/profile")
    return render_template("dashboard.html", csrf=session["csrf"], profile=profile, fields=FIELDS)


FIELDS = [
    ("ownerName", "Owner’s full name", 100), ("businessName", "Shop name", 100),
    ("businessMobile", "Business mobile", 20), ("businessAddress", "Shop address", 300),
    ("businessCity", "City", 60), ("businessGstin", "GSTIN", 20), ("businessPan", "Business PAN", 10),
    ("bankName", "Bank name", 100), ("bankAccountHolder", "Account holder", 100),
    ("bankAccountNumber", "Account number", 100), ("bankIfsc", "IFSC code", 100),
]


def saved_profile():
    with sqlite3.connect(STORE / "account.sqlite3") as db:
        row = db.execute("SELECT details FROM shop_profile WHERE id=1").fetchone()
    return json.loads(row[0]) if row else {}


@app.route("/profile", methods=["GET", "POST"])
def profile_setup():
    if not session.get("owner"):
        return redirect("/login")
    profile = saved_profile()
    error = None
    if request.method == "POST":
        if not session.get("csrf") or request.form.get("csrf") != session["csrf"]:
            abort(400)
        profile = {key: request.form.get(key, "").strip() for key, _, _ in FIELDS}
        for key, label, limit in FIELDS:
            if not profile[key] or len(profile[key]) > limit:
                error = f"Enter {label} (up to {limit} characters)."
                break
        if not error:
            with sqlite3.connect(STORE / "account.sqlite3") as db:
                db.execute("INSERT OR REPLACE INTO shop_profile VALUES (1, ?)", (json.dumps(profile),))
            return redirect("/", 303)
    elif profile:
        return redirect("/")
    return render_template("setup.html", profile=profile, fields=FIELDS, error=error), 422 if error else 200


@app.post("/logout")
def logout():
    if not session.get("csrf") or request.form.get("csrf") != session["csrf"]:
        abort(400)
    session.clear()
    return redirect("/login", 303)


@app.get("/<folder>/<path:name>")
def asset(folder, name):
    if folder not in {"css", "js", "icons"}:
        abort(404)
    return send_from_directory(ROOT / folder, name)


@app.get("/manifest.webmanifest")
def manifest():
    return send_from_directory(ROOT, "manifest.webmanifest")


@app.get("/sw.js")
def worker():
    return send_from_directory(ROOT / "js", "sw.js")


if __name__ == "__main__":
    if owner() is None:
        username = input("Choose the shop owner's username: ").strip()
        password = getpass("Choose a password: ")
        if not username or not password or password != getpass("Confirm password: "):
            raise SystemExit("Account setup incomplete. Run again to retry.")
        with sqlite3.connect(STORE / "account.sqlite3") as db:
            db.execute("INSERT INTO owner VALUES (1, ?, ?)", (username, generate_password_hash(password)))
    app.run()
