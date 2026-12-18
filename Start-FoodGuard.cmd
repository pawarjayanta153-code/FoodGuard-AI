@echo off
setlocal
cd /d "%~dp0"
set "DATABASE_URL=sqlite:///foodguard_local.db"
set "API_PORT=5001"
set "FLASK_ENV=development"
set "PATH=%CD%\.venv-friend\Scripts;%PATH%"
if not exist ".venv-friend\Scripts\python.exe" (
  py -3.12 -m venv .venv-friend || python -m venv .venv-friend
  if errorlevel 1 goto failed
)
if not exist ".venv-friend\foodguard-ready" (
  ".venv-friend\Scripts\python.exe" -m pip install -r requirements.txt
  if errorlevel 1 goto failed
  echo ready>".venv-friend\foodguard-ready"
)
if not exist "node_modules\.bin\concurrently.cmd" (
  call npm.cmd ci --no-audit
  if errorlevel 1 goto failed
)
if not exist "frontend\node_modules\.bin\vite.cmd" (
  call npm.cmd --prefix frontend ci --no-audit
  if errorlevel 1 goto failed
)
echo Use the Network address only on a trusted private Wi-Fi network.
echo Close old FoodGuard servers on ports 3000 and 5001 before starting.
call npm.cmd run dev
if errorlevel 1 goto failed
exit /b 0
:failed
echo Check the first error above. Use Python 3.12 and Node.js 22 or 24.
pause
exit /b 1
