@echo off
setlocal
cd /d "%~dp0"
echo Create the first administrator for your configured LabTrace D1 database.
echo Your password stays hidden while you type.
".venv\Scripts\python.exe" backend\d1_admin.py
if errorlevel 1 goto end
echo Sign in as admin at http://localhost:5173/sign-in?live^&role=admin
:end
pause
