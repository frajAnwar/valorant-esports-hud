@echo off
setlocal
cd /d "%~dp0"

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
  if %errorlevel% neq 0 exit /b 1
)

if not exist "server\dist\index.js" (
  echo Building VALORANT Broadcast Studio...
  call pnpm run build
  if %errorlevel% neq 0 exit /b 1
)

if not exist "hud-overlay\dist\index.html" (
  echo Building HUD Overlay...
  call pnpm run build
  if %errorlevel% neq 0 exit /b 1
)

if not exist "desktop-app\dist\main.js" (
  echo Building Desktop App...
  call pnpm --filter @val-hud/desktop-app build
  if %errorlevel% neq 0 exit /b 1
)

echo Launching VALORANT Broadcast Studio...
call pnpm run start:app
