"""Terms (semesters): the Term box on the Dashboard and the New term button on Student Records."""
import re

from flask import Blueprint, jsonify, request

from database import run
from shared import bad

bp = Blueprint("terms", __name__, url_prefix="/api")

SEMESTER_NAMES = ("1st Semester", "2nd Semester", "Summer")


@bp.get("/terms")
def list_terms():
    return jsonify(run("SELECT id, label FROM terms ORDER BY id"))


@bp.post("/terms")
def add_term():
    d = request.get_json(silent=True) or {}
    semester = str(d.get("semester", "")).strip()
    year = str(d.get("school_year", "")).strip()
    if semester not in SEMESTER_NAMES:
        return bad("Choose the semester: 1st Semester, 2nd Semester, or Summer.")
    match = re.fullmatch(r"(\d{4})-(\d{4})", year)
    if not match or int(match.group(2)) != int(match.group(1)) + 1:
        return bad("School year must look like 2026-2027.")
    label = f"{semester} {year}"          # for example: 1st Semester 2026-2027
    return jsonify(id=run("INSERT INTO terms (label) VALUES (%s)", (label,), "insert"), label=label), 201


@bp.delete("/terms/<int:tid>")
def delete_term(tid):
    run("DELETE FROM terms WHERE id = %s", (tid,), "write")   # its enrollments go with it
    return jsonify(ok=True)
