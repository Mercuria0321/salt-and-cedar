@echo off
setlocal
cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 (
  echo.
  echo Python 3 was not found on PATH.
  echo Install Python 3, or serve this folder with any static HTTP server on port 5178.
  echo.
  pause
  exit /b 1
)

echo.
echo  Salt ^& Cedar — starting local server...
echo  URL: http://127.0.0.1:5178
echo.

start "Salt and Cedar - local server" cmd /k python -m http.server 5178 --bind 127.0.0.1
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:5178"