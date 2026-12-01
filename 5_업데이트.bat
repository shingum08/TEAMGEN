@echo off
chcp 65001 >nul
title TEAMGEN - 업데이트
cd /d "%~dp0"
echo.
echo  TEAMGEN 업데이트
echo  ------------------------------
git pull
if errorlevel 1 (
  echo  [실패] 업데이트에 실패했습니다. Git 설치와 네트워크를 확인하세요.
  pause & exit /b 1
)
call npm install --no-audit --no-fund
echo.
echo  업데이트가 끝났습니다.
pause
