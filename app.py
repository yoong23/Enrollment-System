"""
Enrollment Registration - MCO3 (Multi-Paradigm Mini-Project)
Backend: Python + Flask + MySQL (XAMPP)   |   Frontend: HTML, CSS, JavaScript

Run:  python app.py   (or double-click run_app.bat)   then open http://127.0.0.1:5000

Where things are:
  config.py      settings you may change (database login, tuition rate, school name)
  database.py    MySQL connection and automatic database setup
  shared.py      small helpers used by several pages
  routes/        one file per page: auth, dashboard, students, terms, courses, records, settings
  templates/     the HTML, one file per page
  static/        css/ and js/ (one file per page) and img/
"""
import socket
import time

import mysql.connector
from flask import Flask, jsonify, render_template, request

import config
from database import database_error, ensure_schema, explain
from routes import auth, courses, dashboard, records, settings, students, terms

app = Flask(__name__)
app.secret_key = config.SECRET_KEY
app.register_error_handler(mysql.connector.Error, database_error)

_ready = False
_last_try = 0.0
_last_error = None


def prepare():
    """
    Set up the database once. Runs at startup and, if MySQL was down then, again on a later request
    (at most once every 3 seconds, so a stopped MySQL never makes the pages hang).
    """
    global _ready, _last_try, _last_error
    if _ready:
        return True
    if _last_error is not None and time.time() - _last_try < 3:
        return False
    _last_try = time.time()
    try:
        print("Connecting to MySQL...", flush=True)
        ensure_schema()
        auth.ensure_admin()
        print("Database is ready.", flush=True)
        _ready, _last_error = True, None
    except mysql.connector.Error as err:
        _last_error = explain(err)
        print("Database setup problem:", _last_error, flush=True)
    return _ready


# These need no database, so the sign-in page can always load.
NO_DATABASE_NEEDED = ("/api/config", "/api/me", "/api/logout")


@app.before_request
def setup_once():
    if request.path.startswith("/api/") and request.path not in NO_DATABASE_NEEDED and not prepare():
        return jsonify(error=_last_error or "The database is not ready yet."), 503


# Registered after setup_once so the database is ready before any page code runs.
for page in (auth, dashboard, students, terms, courses, records, settings):
    app.register_blueprint(page.bp)


@app.get("/")
def home():
    return render_template("index.html")


def free_port(start=5000):
    """5000 if it is free, otherwise the next free port (another program may already use 5000)."""
    for port in range(start, start + 20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            if probe.connect_ex(("127.0.0.1", port)) != 0:
                return port
    return start


if __name__ == "__main__":
    prepare()
    port = free_port()
    print(f"Open http://127.0.0.1:{port} in your browser. Press Ctrl+C here to stop.", flush=True)
    app.run(host="127.0.0.1", port=port, debug=False, use_reloader=False)
