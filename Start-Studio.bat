@echo off
setlocal
title VALORANT Broadcast Studio
cd /d "%~dp0"

set "ELECTRON_RUN_AS_NODE="
set "ELECTRON_SKIP_BINARY_DOWNLOAD="

echo ==================================================
echo   VALORANT Broadcast Studio Launcher
echo ==================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js 20+ is required. Download from https://nodejs.org
  pause
  exit /b 1
)

where pnpm >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] pnpm is required. Install with: npm install -g pnpm
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies...
  call pnpm install
  if %errorlevel% neq 0 (
    echo [ERROR] Dependency installation failed.
    pause
    exit /b 1
  )
)

set "NEED_BUILD=0"
if not exist "shared\dist\index.js" set "NEED_BUILD=1"
if not exist "server\dist\index.js" set "NEED_BUILD=1"
if not exist "hud-overlay\dist\index.html" set "NEED_BUILD=1"
if not exist "vision-bridge\dist\index.js" set "NEED_BUILD=1"
if not exist "desktop-app\dist\main.js" set "NEED_BUILD=1"

if "%NEED_BUILD%"=="1" (
  echo Building VALORANT Broadcast Studio packages...
  call pnpm run build
  if %errorlevel% neq 0 (
    echo [ERROR] Build failed. Check the output above.
    pause
    exit /b 1
  )
)

if not exist "desktop-app\node_modules\electron\dist\electron.exe" goto :repair_electron
if not exist "desktop-app\node_modules\electron\path.txt" goto :repair_electron
goto :launch_studio

:repair_electron
echo Electron desktop binary is missing or incomplete. Repairing...
node "desktop-app\scripts\ensure-electron.mjs"
if %errorlevel% neq 0 (
  echo [WARN] Electron binary repair failed. Falling back to browser Studio mode...
  goto :fallback_browser
)

:launch_studio
echo Launching VALORANT Broadcast Studio...
call pnpm run start:app
if %errorlevel% neq 0 (
  echo.
  echo [WARN] Desktop window exited with error code %errorlevel%.
  echo Falling back to browser mode at http://localhost:8080/admin ...
  goto :fallback_browser
)
exit /b 0

:fallback_browser
echo Starting Broadcast Studio Server on http://localhost:8080/admin ...
start "" "http://localhost:8080/admin"
node "server\dist\index.js"
echo.
echo Broadcast Studio Server stopped.
pause
exit /b 1
