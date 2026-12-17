-- Enrollment System (MCO3) - database structure.
-- app.py runs this file by itself on startup, so you normally do NOT need to import it.
-- To build the database by hand instead: phpMyAdmin > Import > schema.sql, then seed.sql (optional sample data).

CREATE DATABASE IF NOT EXISTS enrollment_db CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE enrollment_db;

CREATE TABLE IF NOT EXISTS students (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    student_no  VARCHAR(20)  NOT NULL UNIQUE,
    first_name  VARCHAR(60)  NOT NULL,
    last_name   VARCHAR(60)  NOT NULL,
    program     VARCHAR(60)  NOT NULL,
    department  VARCHAR(80)  NULL,
    year_level  TINYINT      NOT NULL,
    status      ENUM('Regular','Irregular') NOT NULL DEFAULT 'Regular',
    email       VARCHAR(120) NULL,
    created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Course offerings of the college (CCIS). program is a program code such as BSCS, or ALL when the
-- course is shared by every program. year_level 1-4; semester 1 = 1st, 2 = 2nd, 3 = Summer.
CREATE TABLE IF NOT EXISTS courses (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    code        VARCHAR(20)  NOT NULL UNIQUE,
    title       VARCHAR(120) NOT NULL,
    units       TINYINT      NOT NULL,
    program     VARCHAR(20)  NOT NULL DEFAULT 'ALL',
    year_level  TINYINT      NULL,
    semester    TINYINT      NULL
) ENGINE=InnoDB;

-- A term is one semester, e.g. "1st Semester 2026-2027".
CREATE TABLE IF NOT EXISTS terms (
    id     INT AUTO_INCREMENT PRIMARY KEY,
    label  VARCHAR(40) NOT NULL UNIQUE
) ENGINE=InnoDB;

-- One row per (student, course, term). grade stays NULL until a grade is entered.
CREATE TABLE IF NOT EXISTS enrollments (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    student_id  INT NOT NULL,
    course_id   INT NOT NULL,
    term_id     INT NOT NULL,
    grade       DECIMAL(3,2) NULL,
    UNIQUE KEY uq_student_course_term (student_id, course_id, term_id),
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id)  REFERENCES courses(id)  ON DELETE CASCADE,
    FOREIGN KEY (term_id)    REFERENCES terms(id)    ON DELETE CASCADE
) ENGINE=InnoDB;

-- Login accounts. app.py creates the first one (admin / admin123) when the table is empty.
CREATE TABLE IF NOT EXISTS users (
    id             INT AUTO_INCREMENT PRIMARY KEY,
    username       VARCHAR(40)  NOT NULL UNIQUE,
    password_hash  VARCHAR(255) NOT NULL
) ENGINE=InnoDB;
