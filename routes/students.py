"""
Student page: the student list, add / edit / delete, the enrollment slip
(courses, grades, tuition, academic record), enrolling and dropping courses.
"""
from flask import Blueprint, jsonify, request

from config import MAX_UNITS, MISC_FEE, PROGRAMS, RATE_PER_UNIT
from database import run
from shared import (STATUSES, bad, compute_summary, filter_students, resolve_term,
                    sort_students, students_for_term)

bp = Blueprint("students", __name__, url_prefix="/api")


# ---------------------------------------------------------------- validation
def validate_student(d):
    labels = {"student_no": "Student number", "first_name": "First name",
              "last_name": "Last name", "program": "Program"}
    for field, label in labels.items():
        if not str(d.get(field, "")).strip():
            return f"{label} is required."
    if str(d["program"]).strip() not in PROGRAMS:
        return "Program must be one of: " + ", ".join(PROGRAMS) + "."
    try:
        year = int(d.get("year_level"))
    except (TypeError, ValueError):
        return "Year level must be a number from 1 to 4."
    if not 1 <= year <= 4:
        return "Year level must be between 1 and 4."
    email = str(d.get("email") or "").strip()
    if email and "@" not in email:
        return "Email address looks incomplete."
    if str(d.get("status") or "Regular") not in STATUSES:
        return "Status must be Regular or Irregular."
    if len(str(d.get("department") or "")) > 80:
        return "Department must be 80 characters or fewer."
    return None


def student_values(d):
    return (str(d["student_no"]).strip(), str(d["first_name"]).strip(),
            str(d["last_name"]).strip(), str(d["program"]).strip(),
            (str(d.get("department") or "").strip() or None),
            int(d["year_level"]), str(d.get("status") or "Regular"),
            (str(d.get("email") or "").strip() or None))


# ---------------------------------------------------------------- add / list / update / delete
@bp.get("/students")
def list_students():
    rows = filter_students(students_for_term())
    return jsonify(sort_students(rows, request.args.get("sort_by", "name"),
                                 request.args.get("order", "asc")))


@bp.post("/students")
def add_student():
    d = request.get_json(silent=True) or {}
    error = validate_student(d)
    if error:
        return bad(error)
    new_id = run("""INSERT INTO students (student_no, first_name, last_name, program, department,
                                          year_level, status, email)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""", student_values(d), "insert")
    return jsonify(id=new_id), 201


@bp.put("/students/<int:sid>")
def update_student(sid):
    d = request.get_json(silent=True) or {}
    error = validate_student(d)
    if error:
        return bad(error)
    run("""UPDATE students SET student_no=%s, first_name=%s, last_name=%s,
           program=%s, department=%s, year_level=%s, status=%s, email=%s WHERE id=%s""",
        student_values(d) + (sid,), "write")
    return jsonify(ok=True)


@bp.delete("/students/<int:sid>")
def delete_student(sid):
    if not run("DELETE FROM students WHERE id = %s", (sid,), "write"):
        return bad("Student not found.", 404)
    return jsonify(ok=True)


# ---------------------------------------------------------------- the enrollment slip
@bp.get("/students/<int:sid>")
def student_detail(sid):
    student = run("""SELECT id, student_no, first_name, last_name, program, department, year_level,
                            status, email
                     FROM students WHERE id = %s""", (sid,), "one")
    if not student:
        return bad("Student not found.", 404)

    term_id = resolve_term()
    term = run("SELECT id, label FROM terms WHERE id = %s", (term_id,), "one")
    enrollments = run("""SELECT e.id, e.course_id, c.code, c.title, c.units, e.grade
                         FROM enrollments e JOIN courses c ON c.id = e.course_id
                         WHERE e.student_id = %s AND e.term_id = %s ORDER BY c.code""",
                      (sid, term_id))

    # Academic record: every term this student has enrollments in, plus cumulative GWA.
    all_rows = run("""SELECT t.id AS term_id, t.label, c.units, e.grade
                      FROM enrollments e JOIN courses c ON c.id = e.course_id
                      JOIN terms t ON t.id = e.term_id
                      WHERE e.student_id = %s ORDER BY t.id""", (sid,))
    history = []
    for term_row in sorted({(r["term_id"], r["label"]) for r in all_rows}):
        part = compute_summary([r for r in all_rows if r["term_id"] == term_row[0]])
        history.append({"term_id": term_row[0], "label": term_row[1],
                        "units": part["total_units"], "gwa": part["gwa"]})
    overall = compute_summary(all_rows)
    cumulative = {
        "gwa": overall["gwa"],
        "units_taken": overall["total_units"],
        "units_earned": sum(r["units"] for r in all_rows
                            if r["grade"] is not None and r["grade"] <= 3.0),
    }

    return jsonify(student=student, term=term, enrollments=enrollments,
                   summary=compute_summary(enrollments),
                   history=history, cumulative=cumulative,
                   rates={"rate_per_unit": RATE_PER_UNIT, "misc_fee": MISC_FEE,
                          "max_units": MAX_UNITS})


# ---------------------------------------------------------------- enrolling, grades, dropping
@bp.post("/students/<int:sid>/enrollments")
def enroll(sid):
    d = request.get_json(silent=True) or {}
    course = run("SELECT id, code, units FROM courses WHERE id = %s", (d.get("course_id"),), "one")
    if not course:
        return bad("Choose a course to enroll in.")
    term = run("SELECT id, label FROM terms WHERE id = %s", (d.get("term_id"),), "one")
    if not term:
        return bad("Choose a term first. Add one with the New term button on the Student Records page.")
    if not run("SELECT id FROM students WHERE id = %s", (sid,), "one"):
        return bad("Student not found.", 404)

    current = run("""SELECT COALESCE(SUM(c.units), 0) AS units FROM enrollments e
                     JOIN courses c ON c.id = e.course_id
                     WHERE e.student_id = %s AND e.term_id = %s""",
                  (sid, term["id"]), "one")["units"]
    if current + course["units"] > MAX_UNITS:
        return bad(f"Adding {course['code']} would put this student at "
                   f"{int(current + course['units'])} units for {term['label']}. "
                   f"The limit is {MAX_UNITS}.")

    run("INSERT INTO enrollments (student_id, course_id, term_id) VALUES (%s, %s, %s)",
        (sid, course["id"], term["id"]), "insert")
    return jsonify(ok=True), 201


@bp.put("/enrollments/<int:eid>")
def set_grade(eid):
    d = request.get_json(silent=True) or {}
    grade = d.get("grade")
    if grade in ("", None):
        grade = None
    else:
        try:
            grade = float(grade)
        except (TypeError, ValueError):
            return bad("Grade must be a number from 1.00 to 5.00.")
        if not 1.0 <= grade <= 5.0:
            return bad("Grade must be between 1.00 (highest) and 5.00 (lowest).")
    run("UPDATE enrollments SET grade = %s WHERE id = %s", (grade, eid), "write")
    return jsonify(ok=True)


@bp.delete("/enrollments/<int:eid>")
def drop_enrollment(eid):
    run("DELETE FROM enrollments WHERE id = %s", (eid,), "write")
    return jsonify(ok=True)
