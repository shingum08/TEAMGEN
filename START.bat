@echo off
chcp 65001 >nul
title TEAMGEN
cd /d "%~dp0"
echo.
echo   ==========================================
echo    TEAMGEN  -  AI Team Messenger
echo   ==========================================
echo.
node --version >nul 2>&1
if errorlevel 1 goto NONODE
if not exist "node_modules\@anthropic-ai\claude-agent-sdk" goto NOSDK
goto RUN
:NOSDK
echo   [i] Claude SDK not found - running in STUB mode.
echo       Real Claude needs: 2_install.bat
echo.
goto RUN
:NONODE
echo   [!] Node.js is not installed.
echo.
echo   1. Open  https://nodejs.org
echo   2. Download the LTS installer and run it
echo   3. Close this window and run START.bat again
echo.
pause
exit /b 1
:RUN
echo   Starting server. Browser opens automatically.
echo   Closing this window stops TEAMGEN.
echo.
node --no-warnings server/index.mjs
echo.
echo   Server stopped.
pause
