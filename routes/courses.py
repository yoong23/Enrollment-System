"""Courses page: the course offerings of the college (CCIS). Add, edit, delete, and list courses."""
from flask import Blueprint, jsonify, request

from config import PROGRAMS
from database import run
from shared import bad

bp = Blueprint("courses", __name__, url_prefix="/api")

FIELDS = "id, code, title, units, program, year_level, semester"


def optional_int(value, low, high, label):
    """A whole number between low and high, or None when left blank. Returns (number, error)."""
    if value in ("", None):
        return None, None
    try:
        number = int(value)
    except (TypeError, ValueError):
        return None, f"{label} must be a whole number."
    if not low <= number <= high:
        return None, f"{label} must be between {low} and {high}."
    return number, None


def validate_course(d):
    if not str(d.get("code", "")).strip():
        return "Course code is required."
    if not str(d.get("title", "")).strip():
        return "Course title is required."
    try:
        units = int(d.get("units"))
    except (TypeError, ValueError):
        return "Units must be a whole number from 1 to 6."
    if not 1 <= units <= 6:
        return "Units must be between 1 and 6."
    program = str(d.get("program") or "ALL")
    if program != "ALL" and program not in PROGRAMS:
        return "Program must be All programs or one of: " + ", ".join(PROGRAMS) + "."
    if optional_int(d.get("year_level"), 1, 4, "Year level")[1]:
        return optional_int(d.get("year_level"), 1, 4, "Year level")[1]
    return optional_int(d.get("semester"), 1, 3, "Semester")[1]


def course_values(d):
    return (d["code"].strip(), d["title"].strip(), int(d["units"]), str(d.get("program") or "ALL"),
            optional_int(d.get("year_level"), 1, 4, "Year level")[0],
            optional_int(d.get("semester"), 1, 3, "Semester")[0])


@bp.get("/courses")
def list_courses():
    return jsonify(run(f"SELECT {FIELDS} FROM courses ORDER BY code"))


@bp.post("/courses")
def add_course():
    d = request.get_json(silent=True) or {}
    error = validate_course(d)
    if error:
        return bad(error)
    new_id = run("""INSERT INTO courses (code, title, units, program, year_level, semester)
                    VALUES (%s, %s, %s, %s, %s, %s)""", course_values(d), "insert")
    return jsonify(id=new_id), 201


@bp.put("/courses/<int:cid>")
def update_course(cid):
    d = request.get_json(silent=True) or {}
    error = validate_course(d)
    if error:
        return bad(error)
    run("""UPDATE courses SET code=%s, title=%s, units=%s, program=%s, year_level=%s, semester=%s
           WHERE id=%s""", course_values(d) + (cid,), "write")
    return jsonify(ok=True)


@bp.delete("/courses/<int:cid>")
def delete_course(cid):
    run("DELETE FROM courses WHERE id = %s", (cid,), "write")
    return jsonify(ok=True)
