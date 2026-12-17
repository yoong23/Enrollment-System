"""Settings page: admin name and password."""
import mysql.connector
from flask import Blueprint, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from database import run
from shared import bad

bp = Blueprint("settings", __name__, url_prefix="/api")


# ---------------------------------------------------------------- admin name and password
@bp.put("/profile")
def update_profile():
    """Change the admin's name (it is also the login name)."""
    name = str((request.get_json(silent=True) or {}).get("username", "")).strip()
    if not 3 <= len(name) <= 40:
        return bad("Name must be 3 to 40 characters.")
    try:
        run("UPDATE users SET username = %s WHERE username = %s", (name, session["user"]), "write")
    except mysql.connector.IntegrityError:
        return bad("That name is already taken.")
    session["user"] = name
    return jsonify(user=name)


@bp.post("/password")
def change_password():
    d = request.get_json(silent=True) or {}
    user = run("SELECT username, password_hash FROM users WHERE username = %s",
               (session["user"],), "one")
    if not user or not check_password_hash(user["password_hash"], str(d.get("current", ""))):
        return bad("Current password is wrong.")
    new = str(d.get("new", ""))
    if len(new) < 6:
        return bad("New password must be at least 6 characters.")
    run("UPDATE users SET password_hash = %s WHERE username = %s",
        (generate_password_hash(new), user["username"]), "write")
    return jsonify(ok=True)
