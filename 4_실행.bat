@echo off
chcp 65001 >nul
title TEAMGEN
cd /d "%~dp0"
echo.
echo  TEAMGEN 을 시작합니다. 이 창을 닫으면 종료됩니다.
echo.
node --no-warnings server/index.mjs
pause
