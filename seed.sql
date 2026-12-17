-- Optional sample data. app.py loads it only when it creates a brand-new database.
-- Delete the sample rows in the app whenever you like; they will not come back.

USE enrollment_db;

INSERT IGNORE INTO terms (id, label) VALUES (1, '1st Semester 2026-2027');

INSERT IGNORE INTO courses (code, title, units, program, year_level, semester) VALUES
    ('CS101',  'Introduction to Computing',         3, 'ALL',  1, 1),
    ('CS102',  'Computer Programming 1',            3, 'ALL',  1, 1),
    ('CS201',  'Data Structures and Algorithms',    3, 'ALL',  2, 1),
    ('NET101', 'Computer Networking Fundamentals',  3, 'BSIT', 2, 1),
    ('CS204',  'Operating Systems',                 3, 'ALL',  2, 2),
    ('ITE6',   'Web Development with ReactJS',      3, 'BSIT', 3, 1),
    ('CS301',  'Software Engineering',              3, 'BSCS', 3, 2),
    ('CS302',  'Automata Theory and Formal Languages', 3, 'BSCS', 3, 2);

INSERT IGNORE INTO students (student_no, first_name, last_name, program, department, year_level, status, email) VALUES
    ('2024-0001', 'Maria',  'Santos',    'BSIT', 'College of Computing and Information Sciences', 2, 'Regular',   'maria.santos@example.com'),
    ('2024-0002', 'Juan',   'Dela Cruz', 'BSCS', 'College of Computing and Information Sciences', 2, 'Regular',   'juan.delacruz@example.com'),
    ('2023-0105', 'Angela', 'Reyes',     'BSIT', 'College of Computing and Information Sciences', 3, 'Irregular', NULL);
