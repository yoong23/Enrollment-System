"""
Student Records page. One record = one student's enrollment in one term: the courses taken,
the grades, and the units / GWA / tuition worked out from them.

  GET    /api/records        every student with their record summary for the term (filter + sort)
  POST   /api/records        create a record: a student, a term, and the courses taken
  DELETE /api/records/<id>   delete a student's record for the term (their enrollments in it)

Changing the courses or grades of an existing record uses the enrollment routes in students.py.
"""
from flask import Blueprint, jsonify, request

from config import MAX_UNITS
from database import run
from shared import bad, filter_students, resolve_term, sort_students, students_for_term

bp = Blueprint("records", __name__, url_prefix="/api")


@bp.get("/records")
def list_records():
    rows = filter_students(students_for_term())
    return jsonify(sort_students(rows, request.args.get("sort_by", "name"),
                                 request.args.get("order", "asc")))


@bp.post("/records")
def add_record():
    d = request.get_json(silent=True) or {}
    student = run("SELECT id FROM students WHERE id = %s", (d.get("student_id"),), "one")
    if not student:
        return bad("Choose a student.")
    term = run("SELECT id, label FROM terms WHERE id = %s", (d.get("term_id"),), "one")
    if not term:
        return bad("Choose a term first. Add one with the New term button.")
    try:
        ids = sorted({int(i) for i in (d.get("course_ids") or [])})
    except (TypeError, ValueError):
        return bad("The course list is not valid.")
    if not ids:
        return bad("Pick at least one course for this record.")

    marks = ",".join(["%s"] * len(ids))
    courses = run(f"SELECT id, code, units FROM courses WHERE id IN ({marks})", tuple(ids))
    if len(courses) != len(ids):
        return bad("One of the chosen courses no longer exists. Reload the page and try again.")

    taken = {r["course_id"] for r in run(
        "SELECT course_id FROM enrollments WHERE student_id = %s AND term_id = %s",
        (student["id"], term["id"]))}
    new = [c for c in courses if c["id"] not in taken]
    current = run("""SELECT COALESCE(SUM(c.units), 0) AS units FROM enrollments e
                     JOIN courses c ON c.id = e.course_id
                     WHERE e.student_id = %s AND e.term_id = %s""",
                  (student["id"], term["id"]), "one")["units"]
    total = current + sum(c["units"] for c in new)
    if total > MAX_UNITS:        # check everything first, so a record is saved whole or not at all
        return bad(f"These courses make {int(total)} units for {term['label']}. The limit is {MAX_UNITS}.")

    for c in new:
        run("INSERT INTO enrollments (student_id, course_id, term_id) VALUES (%s, %s, %s)",
            (student["id"], c["id"], term["id"]), "insert")
    return jsonify(ok=True, added=len(new)), 201


@bp.delete("/records/<int:sid>")
def delete_record(sid):
    removed = run("DELETE FROM enrollments WHERE student_id = %s AND term_id = %s",
                  (sid, resolve_term()), "write")
    return jsonify(ok=True, removed=removed)


@bp.get("/departments")
def list_departments():
    """Used for the suggestions while typing a department on the student form."""
    rows = run("""SELECT DISTINCT department FROM students
                  WHERE department IS NOT NULL AND department <> '' ORDER BY department""")
    return jsonify([r["department"] for r in rows])
