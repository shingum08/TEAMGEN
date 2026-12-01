@echo off
chcp 65001 >nul
title TEAMGEN - 업데이트
cd /d "%~dp0"
echo.
git pull
if errorlevel 1 (echo   [X] 업데이트 실패. Git 설치와 네트워크를 확인하세요. & pause & exit /b 1)
call npm install --no-audit --no-fund
echo.
echo   업데이트 완료.
pause
