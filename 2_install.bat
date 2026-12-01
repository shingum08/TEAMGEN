@echo off
chcp 65001 >nul
title TEAMGEN - install Claude SDK
cd /d "%~dp0"
echo.
echo   Installing Claude Agent SDK. Needs internet. Takes 1-2 min.
echo   You must be logged in to Claude for real model calls.
echo.
call npm install --no-audit --no-fund
if errorlevel 1 goto FAIL
echo.
echo   Install complete. Run START.bat to launch.
pause
exit /b 0
:FAIL
echo.
echo   [X] Install failed. Check your internet connection.
echo       You can still run in STUB mode without this.
pause
exit /b 1
