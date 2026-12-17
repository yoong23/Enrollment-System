"""
Everything about talking to MySQL:
  - run()            runs one SQL statement on a shared connection
  - ensure_schema()  creates / upgrades the database automatically when the app starts
  - database_error() turns MySQL errors into short messages for the browser
"""
import threading
from decimal import Decimal
from pathlib import Path

import mysql.connector
from flask import jsonify

from config import COLLEGE_NAME, DB_CONFIG, DB_PORTS_TO_TRY

BASE_DIR = Path(__file__).resolve().parent


# ---------------------------------------------------------------- connecting
NO_ANSWER = (2002, 2003, 2013)   # MySQL did not answer at all (not started, or another port)


def connect(with_database=True):
    """
    Open a connection to MySQL. If nothing answers on the port in config.py, the other usual XAMPP
    ports are tried too, and the one that works is remembered. Errors keep MySQL's own message.
    """
    settings = dict(DB_CONFIG)
    if not with_database:
        settings.pop("database", None)
    ports = [settings["port"]] + [p for p in DB_PORTS_TO_TRY if p != settings["port"]]
    first_error = None
    for port in ports:
        try:
            conn = mysql.connector.connect(**{**settings, "port": port})
            DB_CONFIG["port"] = port
            return conn
        except mysql.connector.Error as err:
            if getattr(err, "errno", None) not in NO_ANSWER:
                raise                   # MySQL answered but said no (wrong password...): trying other ports will not help
            first_error = first_error or err
    raise first_error


# ---------------------------------------------------------------- automatic database setup
def sql_statements(filename):
    """Split a .sql file into single statements (comment lines removed)."""
    text = (BASE_DIR / filename).read_text(encoding="utf-8")
    text = "\n".join(line for line in text.splitlines() if not line.strip().startswith("--"))
    statements = [s.strip() for s in text.split(";") if s.strip()]
    # The database name comes from DB_CONFIG, so skip the file's own CREATE DATABASE / USE lines.
    return [s for s in statements if not s.upper().startswith(("CREATE DATABASE", "USE "))]


def ensure_schema():
    """
    Create the database and tables on first run, and upgrade older versions in place,
    so there is nothing to import by hand. Safe to run on every start.
    """
    db = DB_CONFIG["database"]
    conn = connect(with_database=False)
    try:
        cur = conn.cursor()
        cur.execute(f"CREATE DATABASE IF NOT EXISTS `{db}` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci")
        conn.database = db
        cur.execute("SET SESSION lock_wait_timeout = 15")   # fail with a clear message instead of waiting forever

        def count(sql, *params):
            cur.execute(sql, params)
            return cur.fetchone()[0]

        def has_column(table, column):
            return count("""SELECT COUNT(*) FROM information_schema.columns
                            WHERE table_schema=%s AND table_name=%s AND column_name=%s""", db, table, column) > 0

        def has_index(table, index):
            return count("""SELECT COUNT(*) FROM information_schema.statistics
                            WHERE table_schema=%s AND table_name=%s AND index_name=%s""", db, table, index) > 0

        fresh = count("""SELECT COUNT(*) FROM information_schema.tables
                         WHERE table_schema=%s AND table_name='students'""", db) == 0

        for stmt in sql_statements("schema.sql"):
            cur.execute(stmt)

        # --- upgrades from earlier versions of this project
        if not has_column("enrollments", "term_id"):          # version 1 had no terms
            cur.execute("INSERT IGNORE INTO terms (id, label) VALUES (1, '1st Semester 2026-2027')")
            cur.execute("ALTER TABLE enrollments ADD COLUMN term_id INT NOT NULL DEFAULT 1 AFTER course_id")
            cur.execute("ALTER TABLE enrollments ADD UNIQUE KEY uq_student_course_term (student_id, course_id, term_id)")
            if has_index("enrollments", "uq_student_course"):
                cur.execute("ALTER TABLE enrollments DROP INDEX uq_student_course")
            cur.execute("ALTER TABLE enrollments ADD FOREIGN KEY (term_id) REFERENCES terms(id) ON DELETE CASCADE")
            cur.execute("ALTER TABLE enrollments ALTER COLUMN term_id DROP DEFAULT")
        if not has_column("students", "department"):
            cur.execute("ALTER TABLE students ADD COLUMN department VARCHAR(80) NULL AFTER program")
        if not has_column("students", "status"):
            cur.execute("ALTER TABLE students ADD COLUMN status ENUM('Regular','Irregular') "
                        "NOT NULL DEFAULT 'Regular' AFTER year_level")

        if not has_column("courses", "program"):               # courses become CCIS course offerings
            cur.execute("ALTER TABLE courses ADD COLUMN program VARCHAR(20) NOT NULL DEFAULT 'ALL' AFTER units")
            cur.execute("ALTER TABLE courses ADD COLUMN year_level TINYINT NULL AFTER program")
            cur.execute("ALTER TABLE courses ADD COLUMN semester TINYINT NULL AFTER year_level")
            # Place the original sample courses in the curriculum (edit them on the Courses page).
            for code, program, year, sem in (("CS201", "ALL", 2, 1), ("NET101", "BSIT", 2, 1),
                                             ("CS204", "ALL", 2, 2), ("ITE6", "BSIT", 3, 1)):
                cur.execute("UPDATE courses SET program=%s, year_level=%s, semester=%s WHERE code=%s",
                            (program, year, sem, code))
            # The two non-CCIS sample courses go away, but only when nobody is enrolled in them.
            cur.execute("""DELETE FROM courses WHERE code IN ('GE101', 'PE2')
                           AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = courses.id)""")
            # Every student belongs to the college now: fill in blank or old sample departments.
            cur.execute("""UPDATE students SET department=%s
                           WHERE department IS NULL OR department='' OR department='College of Computer Studies'""",
                        (COLLEGE_NAME,))

        if fresh:                                              # sample data only on a brand-new database
            for stmt in sql_statements("seed.sql"):
                cur.execute(stmt)
        conn.commit()
    finally:
        conn.close()


# ---------------------------------------------------------------- running SQL
def to_plain(value):
    """MySQL DECIMAL comes back as Decimal; convert so it can be turned into JSON."""
    return float(value) if isinstance(value, Decimal) else value


def clean(row):
    return {k: to_plain(v) for k, v in row.items()} if row else row


_db_lock = threading.RLock()   # one connection, used by one request at a time
_conn = None


def get_conn():
    """
    Reuse one open connection. Opening a connection can take several seconds on some
    computers, so doing it for every click made the app crawl or time out.
    """
    global _conn
    if _conn is not None:
        try:
            if _conn.is_connected():
                return _conn
        except mysql.connector.Error:
            pass
        try:
            _conn.close()
        except mysql.connector.Error:
            pass
    try:
        _conn = connect()
    except mysql.connector.Error as err:
        if getattr(err, "errno", None) != 1049:      # 1049 = the database does not exist yet: create it, then connect
            raise
        ensure_schema()
        _conn = connect()
    _conn.autocommit = True      # every statement is saved at once and always reads fresh data
    return _conn


def run(sql, params=(), mode="all"):
    """
    Run one SQL statement.
    mode: "all" -> list of rows, "one" -> single row or None,
          "insert" -> new row id, "write" -> number of affected rows
    """
    global _conn
    with _db_lock:
        try:
            cur = get_conn().cursor(dictionary=True)
            try:
                cur.execute(sql, params)
                if mode == "all":
                    return [clean(r) for r in cur.fetchall()]
                if mode == "one":
                    return clean(cur.fetchone())
                return cur.lastrowid if mode == "insert" else cur.rowcount
            finally:
                cur.close()
        except (mysql.connector.OperationalError, mysql.connector.InterfaceError):
            _conn = None         # a broken connection is replaced on the next call
            raise


# ---------------------------------------------------------------- error messages
def explain(e):
    """One short sentence that says what went wrong and what to do, always with MySQL's own message."""
    errno = getattr(e, "errno", None)
    detail = getattr(e, "msg", None) or str(e)
    if errno in NO_ANSWER:
        return ("Can't reach the database. Open the XAMPP Control Panel and start MySQL (it must turn green). "
                f"If it is already green, check the port and login in config.py. (MySQL says: {detail})")
    if errno == 1045:
        return ("MySQL refused the user name or password in config.py. XAMPP's default is user root with an empty "
                f"password. (MySQL says: {detail})")
    if errno == 1049:
        return ("The database enrollment_db does not exist and could not be created. Check that the user in "
                f"config.py may create databases. (MySQL says: {detail})")
    if errno in (1205, 1213, 2055) or "timed out" in str(e).lower():
        return ("MySQL is answering too slowly, or another program is holding the database. Close any other running "
                "copy of this app, stop and start MySQL in XAMPP, then try again.")
    if errno in (1054, 1146):
        return "The database is out of date. Stop the app and start it again (python app.py); it upgrades the database when it starts."
    return f"Database error {errno or ''}: {detail}".replace("error :", "error:")


def database_error(e):
    """Registered in app.py: any MySQL error becomes a short JSON message the page can show."""
    if getattr(e, "errno", None) == 1062:
        return jsonify(error="That already exists: a duplicate student number, course code, "
                             "term name, or the same course twice in one term."), 409
    return jsonify(error=explain(e)), 500
