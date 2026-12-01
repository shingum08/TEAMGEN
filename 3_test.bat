@echo off
chcp 65001 >nul
title TEAMGEN - self test
cd /d "%~dp0"
echo.
echo   Running self tests - no credential needed.
echo.
node --no-warnings tests/smoke.mjs
echo.
echo   ----------------------------------------
node --no-warnings tests/http.mjs
echo.
pause
