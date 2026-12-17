# Enrollment Registration (MCO-3)

Multi-paradigm mini-project: an enrollment and registration system for student records.

- **Python** (Flask) for the backend, **JavaScript** (plus HTML and CSS) for the frontend
- **MySQL** through XAMPP for the database

## Run it (Windows + XAMPP)

1. Open the **XAMPP Control Panel** and click **Start** next to **MySQL** until it turns **green**. (Apache is not needed.)
2. Double-click **`run_app.bat`**. It installs the Python packages (first time only) and starts the app.
   Or do it by hand in a terminal inside this folder (the one that contains `app.py`):
   ```
   pip install -r requirements.txt
   python app.py
   ```
3. Open the address the terminal prints (normally http://127.0.0.1:5000) and sign in.

**If it says it cannot reach the database:** run `python check_database.py`. It tests each step (the package, MySQL, the login, the database) and tells you what to fix. The error message in the app also shows MySQL's own reason now.

**There is nothing to import.** On startup the app creates the `enrollment_db` database and its tables if they are missing, and it upgrades an older copy in place (your students, courses, and enrollments are kept). The upgrade to the CCIS version adds program, year level, and semester to each course, fills blank student departments with the college name, and removes the old sample courses GE101 and PE2 if nobody is enrolled in them. A brand-new database also gets a few sample students and courses.

**First login:** username `admin`, password `admin123`. Change both in **Settings**.

If your MySQL root account has a password, put it in `DB_CONFIG` in `config.py`.

## Project structure

The code is split so each page has its own files. To change a page, open that page's files.

```
enrollment_system/
  app.py              starts the app (short: it only connects the pieces below)
  config.py           settings you may change: database login, tuition rate, school name
  database.py         MySQL connection and automatic database setup
  shared.py           small helpers used by several pages (calculations, sorting)
  schema.sql          database structure (app.py runs it for you)
  seed.sql            sample data for a brand-new database
  requirements.txt    Python packages
  run_app.bat         double-click to install the packages and start the app (Windows)
  check_database.py   tests the MySQL connection step by step and says what to fix

  routes/             BACKEND, one file per page
    auth.py             sign in / out
    dashboard.py        dashboard totals
    students.py         students, enrollment slip, enrolling, grades
    terms.py            terms (semesters)
    courses.py          CCIS course offerings
    records.py          student records: list, create, delete (one record = one student in one term)
    settings.py         admin name and password

  templates/          HTML, one file per page
    index.html          the shell that puts the pieces together
    login.html          sign-in page
    layout/             sidebar.html, topbar.html, icons.html (the icon set)
    pages/              dashboard.html, students.html, courses.html, records.html, settings.html
    dialogs/            student.html, profile.html, course.html, record.html, new_record.html, term.html (pop-ups and side sheet)

  static/
    css/                one stylesheet per part: theme, base, layout, login, dashboard,
                        students, courses, records, settings, print
    js/                 one script per part: core, terms, layout, login, dashboard,
                        students, courses, records, settings, main
    img/                campus.jpg (the sign-in background)
```

## Where to change what?

| I want to change... | Open these |
|---|---|
| Sign-in page | `templates/login.html`, `static/css/login.css`, `static/js/login.js`, `routes/auth.py` |
| Dashboard | `templates/pages/dashboard.html`, `static/css/dashboard.css`, `static/js/dashboard.js`, `routes/dashboard.py` |
| Student page (profiles) | `templates/pages/students.html`, `templates/dialogs/student.html`, `templates/dialogs/profile.html`, `static/css/students.css`, `static/js/students.js`, `routes/students.py` |
| Courses | `templates/pages/courses.html`, `templates/dialogs/course.html`, `static/css/courses.css`, `static/js/courses.js`, `routes/courses.py` |
| Student Records and the enrollment slip | `templates/pages/records.html`, `templates/dialogs/record.html`, `templates/dialogs/new_record.html`, `static/css/records.css`, `static/js/records.js`, `routes/records.py` (courses and grades inside a record: `routes/students.py`) |
| Settings (name and password) | `templates/pages/settings.html`, `static/css/settings.css`, `static/js/settings.js`, `routes/settings.py` |
| Sidebar, top bar, dark mode | `templates/layout/`, `static/css/layout.css`, `static/js/layout.js` |
| Colors and the page background | `static/css/theme.css` |
| Buttons, tables, pop-ups, badges | `static/css/base.css` |
| Icons | `templates/layout/icons.html` |
| Printed slip | `static/css/print.css`, `printSlip()` in `static/js/records.js` |
| Tuition rate, school and college name, programs, database login | `config.py` |

The scripts in `static/js/` load in a fixed order (set in `templates/index.html`): `core` first and `main` last.

## Campus photo on the sign-in page

The sign-in page uses `static/img/campus.jpg` as its background, under a light green gradient (set in `static/css/login.css`). To use another photo, replace that file and keep the name `campus.jpg`. A wide, landscape photo works best.

## Pages

| Sidebar | What it does |
|---|---|
| **Dashboard** | The summary page (read-only). Cards for students on the roll, enrolled, courses offered, units, average GWA, and tuition for the chosen term; a regular/irregular chart, students per year level, highest GWA, recently added students, and a breakdown table by program or department. The banner has the **Term** box (type a term or pick one from the list; the newest term is chosen automatically) and quick buttons for a new student and a new record. |
| **Student** | Student profiles. Add, edit, and delete students; search, filter by program, year, and status; sort. Click a student to open their profile (details, cumulative GWA, terms) and jump to their record. |
| **Courses** | The course offerings of the college (CCIS) only. Each course has a program (BSCS or BSIT), year level, semester, and units (typed by hand). Add, edit, delete, search, filter, and sort. |
| **Student Records** | One record = one student in one term (the term chosen on the Dashboard is shown under the page title). Add a record (choose the student and their courses), open it to change courses and enter grades, print the enrollment slip, or delete the record. The list sorts by name, student no., program, year, status, courses, units, GWA, or tuition. The **New term** button opens a box where you choose the semester and the school year, for example 1st Semester 2026-2027. |
| **Settings** | Change the admin name and password. |
| **Log out** | Signs out and returns to the sign-in page. |

The top bar has the dark mode button (your choice is remembered) and the profile chip with the admin name.

## How it covers the MCO3 requirements

| Requirement | Where |
|---|---|
| Add, update, delete student records | `routes/students.py` (profiles) and `routes/records.py` (term records); Student and Student Records pages |
| Sorted list by various criteria | `sort_students()` in `shared.py`; sort menus on the Student, Courses, and Student Records pages |
| Perform calculations | `compute_summary()` in `shared.py` (units, GWA, tuition, cumulative GWA) and `summarize()` / `grouped()` in `routes/dashboard.py` |
| Serialize data for storage and retrieval | Every record is stored in MySQL and read back by the routes in `routes/`; the pages exchange it as JSON |
| Two programming languages | Python (backend logic) and JavaScript (frontend logic) |

## Settings you can change (`config.py`)

- `RATE_PER_UNIT` tuition per unit, `MISC_FEE` flat fee, `MAX_UNITS` per-term unit limit
- `SCHOOL_NAME` shown on the sign-in page and the printed slip
- `COLLEGE_NAME`, `COLLEGE_SHORT` the college whose courses the Courses page lists (CCIS)
- `PROGRAMS` the degree programs of the college (default `BSCS`, `BSIT`); add more, for example `"BSIS"`, and they appear in every program menu
- `SECRET_KEY` signs the login cookie; replace it with your own long random text

Grades use the 1.00 (highest) to 5.00 (lowest) scale. A GWA of 3.00 or better shows as Passing.

## If the database does not connect

- MySQL must be **green** in the XAMPP Control Panel. If it will not start, another MySQL may already use port 3306: in XAMPP click **Config** next to MySQL > `my.ini` and change both `port=3306` lines (for example to 3307), or stop the other MySQL. The app tries ports 3306, 3307 and 3308 by itself; for another port set `"port"` in `DB_CONFIG` in `config.py`.
- If you gave the MySQL `root` account a password, put it in `DB_CONFIG` in `config.py`.
- Run `python check_database.py` to see exactly which step fails.

## If the app is slow or says "timed out"

- Close any other terminal still running `python app.py`, then in XAMPP click **Stop** and **Start** next to MySQL, and run the app again.
- If MySQL is slow to accept connections on your computer, open XAMPP > MySQL **Config** > `my.ini`, add the line `skip-name-resolve` under `[mysqld]`, save, and restart MySQL.

## Good to know

- The admin name is also the login name. If you change it, sign in with the new one.
- Login is meant for a class project on your own computer: there is no lockout after wrong passwords and no screen for adding more accounts.
- Year levels run from 1 to 4. Deleting a record deletes one student's courses and grades for one term.
- The fonts load from Google Fonts when you are online; offline, the site falls back to Segoe UI.
