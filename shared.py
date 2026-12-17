"""
Small pieces that more than one page needs:
  - bad()                 a JSON error reply
  - compute_summary()     units, GWA and tuition for one student's enrollments
  - students_for_term()   every student with units / GWA / tuition for one term
  - filter_students()     the search and filters used by the Student and Student Records lists
  - sort_students()       the sorting used by the Student and Student Records lists
"""
from flask import jsonify, request

from config import MISC_FEE, RATE_PER_UNIT
from database import run

STATUSES = ("Regular", "Irregular")


def bad(message, status=400):
    return jsonify(error=message), status


# ---------------------------------------------------------------- calculations
def compute_summary(enrollments):
    """Units, GWA (units-weighted average of grades) and tuition for one student."""
    total_units = sum(e["units"] for e in enrollments)
    graded = [e for e in enrollments if e["grade"] is not None]
    graded_units = sum(e["units"] for e in graded)
    gwa = None
    if graded_units:
        gwa = round(sum(e["units"] * e["grade"] for e in graded) / graded_units, 2)

    tuition_fee = total_units * RATE_PER_UNIT
    misc_fee = MISC_FEE if total_units else 0
    if gwa is None:
        remark = "No grades yet"
    elif gwa <= 3.0:
        remark = "Passing"
    else:
        remark = "Below passing"
    return {
        "total_units": total_units,
        "graded_units": graded_units,
        "gwa": gwa,
        "tuition_fee": tuition_fee,
        "misc_fee": misc_fee,
        "total_due": tuition_fee + misc_fee,
        "remark": remark,
    }


# ---------------------------------------------------------------- the student list for one term
STUDENT_LIST_SQL = """
    SELECT s.id, s.student_no, s.first_name, s.last_name, s.program, s.department, s.year_level,
           s.status, s.email,
           COUNT(e.id) AS course_count,
           COALESCE(SUM(c.units), 0) AS total_units,
           SUM(CASE WHEN e.grade IS NOT NULL THEN c.units * e.grade END) AS weighted,
           SUM(CASE WHEN e.grade IS NOT NULL THEN c.units END) AS graded_units
    FROM students s
    LEFT JOIN enrollments e ON e.student_id = s.id AND e.term_id = %s
    LEFT JOIN courses c ON c.id = e.course_id
    GROUP BY s.id, s.student_no, s.first_name, s.last_name, s.program, s.department, s.year_level,
             s.status, s.email
"""


def resolve_term():
    """Term chosen with ?term_id=..., otherwise the newest term."""
    raw = request.args.get("term_id", "")
    if raw.isdigit():
        return int(raw)
    return run("SELECT MAX(id) AS id FROM terms", mode="one")["id"]


def with_totals(row):
    """Add gwa and tuition to a row from STUDENT_LIST_SQL."""
    units = row["total_units"] or 0
    graded_units = row.pop("graded_units") or 0
    weighted = row.pop("weighted") or 0
    row["total_units"] = units
    row["gwa"] = round(weighted / graded_units, 2) if graded_units else None
    row["tuition"] = units * RATE_PER_UNIT + (MISC_FEE if units else 0)
    return row


def students_for_term():
    return [with_totals(r) for r in run(STUDENT_LIST_SQL, (resolve_term(),))]


def filter_students(rows):
    """Apply the search / filter choices in the URL (used by the Student and Student Records lists)."""
    a = request.args
    q = a.get("q", "").strip().lower()
    if q:
        rows = [r for r in rows if q in
                f"{r['first_name']} {r['last_name']} {r['student_no']} {r['program']}".lower()]
    if a.get("program"):
        rows = [r for r in rows if r["program"] == a["program"]]
    if a.get("year"):
        rows = [r for r in rows if str(r["year_level"]) == a["year"]]
    if a.get("status"):
        rows = [r for r in rows if r["status"] == a["status"]]
    if a.get("department"):
        rows = [r for r in rows if (r["department"] or "") == a["department"]]
    if a.get("has") == "with":            # students that already have a record in the chosen term
        rows = [r for r in rows if r["course_count"]]
    elif a.get("has") == "none":
        rows = [r for r in rows if not r["course_count"]]
    return rows


# ---------------------------------------------------------------- sorting
SORT_KEYS = {
    "name": lambda r: (r["last_name"].lower(), r["first_name"].lower()),
    "student_no": lambda r: r["student_no"],
    "program": lambda r: (r["program"].lower(), r["year_level"]),
    "department": lambda r: (r["department"] or "").lower(),
    "status": lambda r: (r["status"], r["last_name"].lower()),
    "year_level": lambda r: r["year_level"],
    "total_units": lambda r: r["total_units"],
    "gwa": lambda r: r["gwa"],            # None (no grades) is always listed last
    "tuition": lambda r: r["tuition"],
    "courses": lambda r: r["course_count"],
    "added": lambda r: r["id"],           # newest students have the highest id
}


def sort_students(rows, sort_by, order):
    key = SORT_KEYS.get(sort_by, SORT_KEYS["name"])
    have_value = [r for r in rows if key(r) is not None]
    no_value = [r for r in rows if key(r) is None]
    have_value.sort(key=key, reverse=(order == "desc"))
    return have_value + no_value
