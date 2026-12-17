"""Dashboard page: overall totals for a term, and the breakdown by program or department."""
from collections import Counter

from flask import Blueprint, jsonify

from database import run
from shared import resolve_term, students_for_term

bp = Blueprint("dashboard", __name__, url_prefix="/api")


def summarize(rows):
    """Totals for a list of students (rows from students_for_term)."""
    enrolled = [r for r in rows if r["total_units"] > 0]
    gwas = [r["gwa"] for r in rows if r["gwa"] is not None]
    return {
        "on_roll": len(rows),
        "enrolled": len(enrolled),
        "regular": sum(1 for r in enrolled if r["status"] == "Regular"),
        "irregular": sum(1 for r in enrolled if r["status"] == "Irregular"),
        "units": sum(r["total_units"] for r in rows),
        "avg_gwa": round(sum(gwas) / len(gwas), 2) if gwas else None,
        "tuition": sum(r["tuition"] for r in rows),
    }


def grouped(rows, key):
    buckets = {}
    for r in rows:
        buckets.setdefault((r[key] or "").strip() or "Not set", []).append(r)
    return [dict(name=name, **summarize(members))
            for name, members in sorted(buckets.items(), key=lambda kv: kv[0].lower())]


def brief(r):
    """The few fields the dashboard lists show for a student."""
    return {k: r[k] for k in ("id", "first_name", "last_name", "student_no", "program", "year_level", "gwa")}


@bp.get("/dashboard")
def dashboard():
    rows = students_for_term()
    term = run("SELECT id, label FROM terms WHERE id = %s", (resolve_term(),), "one")
    graded = sorted((r for r in rows if r["gwa"] is not None),
                    key=lambda r: (r["gwa"], r["last_name"].lower()))
    newest = sorted(rows, key=lambda r: r["id"], reverse=True)
    years = Counter(r["year_level"] for r in rows)
    return jsonify(term=term, totals=summarize(rows),
                   courses=run("SELECT COUNT(*) AS n FROM courses", mode="one")["n"],
                   by_year=[{"year": y, "count": n} for y, n in sorted(years.items())],
                   top_gwa=[brief(r) for r in graded[:5]],
                   recent=[brief(r) for r in newest[:5]],
                   by_program=grouped(rows, "program"),
                   by_department=grouped(rows, "department"))
