@echo off
chcp 65001 >nul
title TEAMGEN - 설치
cd /d "%~dp0"
echo.
echo  TEAMGEN 설치
echo  ------------------------------
echo  Claude Agent SDK 를 설치합니다. (인터넷 필요)
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo.
  echo  [실패] 설치에 실패했습니다. 인터넷 연결을 확인하세요.
  echo  설치 없이도 "가짜 응답 모드"로 실행할 수 있습니다.
  pause & exit /b 1
)
echo.
echo  설치가 끝났습니다. 4_실행.bat 을 실행하세요.
pause
