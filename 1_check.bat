@echo off
chcp 65001 >nul
title TEAMGEN - environment check
cd /d "%~dp0"
echo.
echo   TEAMGEN environment check
echo   ----------------------------------------
node --version >nul 2>&1
if errorlevel 1 goto NONODE
for /f "delims=" %%v in ('node --version') do echo   Node.js : %%v
node -e "const{DatabaseSync}=require('node:sqlite');new DatabaseSync(':memory:');" 2>nul
if errorlevel 1 goto NOSQLITE
echo   SQLite  : OK
goto SDKCHK
:NOSQLITE
echo   SQLite  : NOT AVAILABLE - need Node 22.5 or newer
:SDKCHK
if exist "node_modules\@anthropic-ai\claude-agent-sdk" goto HASSDK
echo   SDK     : not installed - STUB mode
goto DONE
:HASSDK
echo   SDK     : installed
:DONE
echo.
echo   Check complete. Run START.bat to launch.
pause
exit /b 0
:NONODE
echo   [X] Node.js not found - install LTS from https://nodejs.org
pause
exit /b 1
