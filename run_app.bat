@echo off
REM Double-click this file to start the Enrollment system.
REM Before that: open the XAMPP Control Panel and click Start next to MySQL (it must turn green).
cd /d "%~dp0"

set PY=python
where python >nul 2>&1 || set PY=py

echo Installing / checking the Python packages (only slow the first time)...
%PY% -m pip install -r requirements.txt
if errorlevel 1 (
  echo.
  echo Could not install the packages. Check your internet connection and that Python is installed.
  pause
  exit /b 1
)

echo.
%PY% app.py
echo.
pause
