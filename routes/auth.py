"""
Sign-in page: log in, log out, who is signed in, and the public school name.
Every other /api route requires a signed-in user (see require_login below).
"""
import mysql.connector
from flask import Blueprint, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from config import COLLEGE_NAME, COLLEGE_SHORT, MAX_UNITS, PROGRAMS, SCHOOL_NAME
from database import run
from shared import bad

bp = Blueprint("auth", __name__, url_prefix="/api")


def public_info():
    """School, college and program names that the pages need (no secrets)."""
    return dict(school_name=SCHOOL_NAME, college_name=COLLEGE_NAME,
                college_short=COLLEGE_SHORT, programs=PROGRAMS, max_units=MAX_UNITS)


@bp.before_app_request
def require_login():
    open_paths = ("/api/login", "/api/me", "/api/config")
    if request.path.startswith("/api/") and request.path not in open_paths and "user" not in session:
        return jsonify(error="Please sign in."), 401


@bp.get("/config")
def config():
    """Public: the login page needs the school name before anyone signs in."""
    return jsonify(**public_info())


@bp.get("/me")
def me():
    if "user" not in session:
        return bad("Please sign in.", 401)
    return jsonify(user=session["user"], **public_info())


@bp.post("/login")
def login():
    d = request.get_json(silent=True) or {}
    ensure_admin()
    user = run("SELECT username, password_hash FROM users WHERE username = %s",
               (str(d.get("username", "")).strip(),), "one")
    if not user or not check_password_hash(user["password_hash"], str(d.get("password", ""))):
        return bad("Wrong username or password.", 401)
    session["user"] = user["username"]
    return jsonify(user=user["username"], **public_info())


@bp.post("/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


def ensure_admin():
    """First run: create the default login so you can get in."""
    try:
        if not run("SELECT id FROM users LIMIT 1", mode="one"):
            run("INSERT INTO users (username, password_hash) VALUES (%s, %s)",
                ("admin", generate_password_hash("admin123")), "insert")
            print("Created the first login -> username: admin  password: admin123")
            print("Sign in, then change the password in Settings.")
    except mysql.connector.Error as err:
        print("Could not check the users table:", err)
