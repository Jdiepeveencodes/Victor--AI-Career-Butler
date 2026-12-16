@echo off
setlocal
cd /d "%~dp0.."
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 22.13 or newer is required. Install it, then open Victor again.
  pause
  exit /b 1
)
echo Starting Victor. Leave this window open. Closing it stops the assistant and the scheduled scan.
start "" powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0open-playground.ps1"
call npm run dev
if errorlevel 1 pause
