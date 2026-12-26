@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   没有找到 Node.js。请先安装： https://nodejs.org  （装完重新双击本文件）
  echo.
  pause
  exit /b 1
)
start "" http://127.0.0.1:5178
node serve.mjs
