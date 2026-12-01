@echo off
chcp 65001 >nul
title TEAMGEN - 자체 테스트
cd /d "%~dp0"
echo.
echo   자체 테스트를 실행합니다 (자격증명 필요 없음).
echo.
node --no-warnings tests/smoke.mjs
echo.
echo   ----------------------------------------
node --no-warnings tests/http.mjs
echo.
pause
