@echo off
setlocal

set "APP_EXE=%~dp0app\dist\playcanvas-hub\playcanvas-hub-win_x64.exe"
if not exist "%APP_EXE%" (
    echo PlayCanvas Hub executable not found at:
    echo   %APP_EXE%
    pause
    exit /b 1
)

for /f "tokens=5" %%a in ('netstat -ano ^| findstr /r "127\.0\.0\.1:4000 .*LISTENING"') do taskkill /PID %%a /T /F >nul 2>&1

start "" "%APP_EXE%"
exit /b 0
