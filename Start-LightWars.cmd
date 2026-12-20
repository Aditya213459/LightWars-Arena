@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22.13 or later from https://nodejs.org then run this file again.
  pause
  exit /b 1
)
if not defined PORT set PORT=8080
echo Leave this window open while you play.
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%/"
node server/server.js
pause
