@echo off
cd /d "%~dp0"

for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3000 " ^| findstr "LISTENING"') do (
  echo Stopping existing process on port 3000 (PID %%a)...
  taskkill /F /T /PID %%a >nul 2>&1
)

if not exist ".next\BUILD_ID" (
  echo Building ToolNest for production...
  call npm run build
  if errorlevel 1 (
    echo Build failed!
    pause
    exit /b 1
  )
)

set NODE_ENV=production
echo Starting ToolNest QR Print Shop on http://localhost:3000/admin ...
start "" "http://localhost:3000/admin"
node server.mjs
pause
