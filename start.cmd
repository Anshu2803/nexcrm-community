@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24.14 or later from https://nodejs.org and reopen this file.
  pause
  exit /b 1
)
if not exist dist\index.html (
  call npm ci
  if errorlevel 1 exit /b 1
  call npm run build
  if errorlevel 1 exit /b 1
)
set "NEX_PROTECT=1"
node server.mjs
pause
