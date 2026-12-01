@echo off
chcp 65001 >nul
title TEAMGEN - 연결 테스트
cd /d "%~dp0"
echo.
echo  TEAMGEN 연결 테스트
echo  ------------------------------
node --no-warnings server/index.mjs --check
pause
