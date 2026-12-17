"""
Settings you may want to change. The rest of the project reads them from here.
"""

# XAMPP's default MySQL user is "root" with an empty password, on port 3306.
DB_CONFIG = {
    "host": "127.0.0.1",        # 127.0.0.1 instead of "localhost" avoids slow IPv6 lookups on Windows
    "port": 3306,               # the port shown next to MySQL in the XAMPP Control Panel
    "user": "root",
    "password": "",
    "database": "enrollment_db",
    "connection_timeout": 8,    # seconds to wait for MySQL before showing a clear error (no more endless waiting)
    "use_pure": True,           # pure-Python driver: works on every Python version, including the newest
    "charset": "utf8mb4",
    "collation": "utf8mb4_general_ci",   # XAMPP uses MariaDB, which does not know the newer MySQL default collation
}
# If MySQL does not answer on the port above, the app also tries these ports (XAMPP moves MySQL to 3307
# when another MySQL is already installed on the computer) and remembers the one that works.
DB_PORTS_TO_TRY = (3306, 3307, 3308)

RATE_PER_UNIT = 350.00   # tuition per unit (pesos) - change to your school's rate
MISC_FEE = 1500.00       # flat miscellaneous fee, charged once if enrolled in 1+ course
MAX_UNITS = 24           # maximum units a student may carry per term
SCHOOL_NAME = "Northwest Samar State University"   # shown on the sign-in page and the printed slip
COLLEGE_NAME = "College of Computing and Information Sciences"   # the Courses page lists this college's offerings only
COLLEGE_SHORT = "CCIS"
PROGRAMS = ["BSCS", "BSIT"]   # degree programs of the college; add more here (for example "BSIS")
SECRET_KEY = "change-this-secret-key"              # signs the login cookie; use any long random text
