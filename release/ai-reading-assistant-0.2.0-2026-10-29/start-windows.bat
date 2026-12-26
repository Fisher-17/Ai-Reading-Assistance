@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js was not found on this computer.
  echo   Install it from https://nodejs.org , then run this file again.
  echo.
  pause
  exit /b 1
)
node serve.mjs
echo.
echo   Server stopped. Press any key to close this window.
pause >nul
