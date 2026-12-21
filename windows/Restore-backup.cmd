@echo off
setlocal
cd /d "%~dp0"
"runtime\node.exe" app\launch.mjs restore
pause
