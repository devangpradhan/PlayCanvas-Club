@echo off
setlocal

set "APP_DIR=%~dp0app"
set "APP_EXE=%APP_DIR%\dist\playcanvas-hub\playcanvas-hub-win_x64.exe"
if not exist "%APP_EXE%" (
    echo PlayCanvas Hub executable not found at:
    echo   %APP_EXE%
    pause
    exit /b 1
)

for /f "tokens=5" %%a in ('netstat -ano ^| findstr /c:"127.0.0.1:4000" ^| findstr /c:"LISTENING"') do (
    if not "%%a"=="0" if not "%%a"=="4" taskkill /PID %%a /T /F >nul 2>&1
)
for /f "tokens=5" %%a in ('netstat -ano ^| findstr /c:"127.0.0.1:4100" ^| findstr /c:"LISTENING"') do (
    if not "%%a"=="0" if not "%%a"=="4" taskkill /PID %%a /T /F >nul 2>&1
)

cd /d "%APP_DIR%"
start "" "%APP_EXE%" --path="%APP_DIR%" --load-dir-res
exit /b 0
