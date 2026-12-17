"""
Run this when the app says it cannot reach the database:   python check_database.py
It checks, one step at a time, whether Python can talk to MySQL (XAMPP) and says what to fix.
"""
import sys

print(f"Python {sys.version.split()[0]}")
try:
    import mysql.connector
    print(f"[ok] mysql-connector-python {mysql.connector.__version__} is installed")
except ImportError:
    print("[X] The package mysql-connector-python is missing. Run:  pip install -r requirements.txt")
    sys.exit(1)

import config
from database import connect, ensure_schema, explain

s = config.DB_CONFIG
print(f"Trying MySQL at {s['host']} port {s['port']} as user '{s['user']}' "
      f"({'with' if s['password'] else 'no'} password); also trying ports {list(config.DB_PORTS_TO_TRY)}...")
try:
    conn = connect(with_database=False)
except mysql.connector.Error as err:
    print("[X]", explain(err))
    sys.exit(1)
version = getattr(conn, "server_info", None) or conn.get_server_info()
print(f"[ok] Connected to MySQL on port {s['port']}  (server version {version})")
conn.close()

try:
    ensure_schema()
except mysql.connector.Error as err:
    print("[X] Could not set up the database:", explain(err))
    sys.exit(1)
print(f"[ok] Database '{s['database']}' and its tables are ready")

conn = connect()
cur = conn.cursor()
for table in ("students", "courses", "terms", "enrollments", "users"):
    cur.execute(f"SELECT COUNT(*) FROM {table}")
    print(f"     {table}: {cur.fetchone()[0]} rows")
conn.close()
print("\nEverything works. Start the app with:  python app.py")
if s["port"] != config.DB_PORTS_TO_TRY[0]:
    print(f"(MySQL is on port {s['port']}. The app finds it by itself, or set \"port\": {s['port']} in config.py.)")
