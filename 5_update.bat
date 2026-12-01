@echo off
chcp 65001 >nul
title TEAMGEN - update
cd /d "%~dp0"
echo.
git pull
if errorlevel 1 goto FAIL
call npm install --no-audit --no-fund
echo.
echo   Update complete.
pause
exit /b 0
:FAIL
echo   [X] Update failed. Check Git and network.
pause
exit /b 1
