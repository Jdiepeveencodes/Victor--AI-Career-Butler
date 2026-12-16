@echo off
setlocal
cd /d "%~dp0.."
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 22.13 or newer is required. Install it, then open Victor again.
  pause
  exit /b 1
)
set "SDK=%CD%\node_modules\.bin\agent-sdk.cmd"
if not exist "%SDK%" (
  echo Victor's tools are not installed. In this folder run: npm install
  pause
  exit /b 1
)
call "%SDK%" whoami >nul 2>&1
if errorlevel 1 (
  echo Victor needs a Cursor sign-in before it can answer. Your browser will open.
  call "%SDK%" login
  if errorlevel 1 (
    echo Sign-in did not finish. Open Victor again after the browser sign-in succeeds.
    pause
    exit /b 1
  )
)
echo Starting Victor. Leave this window open. Closing it stops the assistant and the scheduled scan.
start "" powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0open-playground.ps1"
call npm run dev
if errorlevel 1 pause
