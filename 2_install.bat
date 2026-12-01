@echo off
chcp 65001 >nul
title TEAMGEN - Claude SDK 설치
cd /d "%~dp0"
echo.
echo   Claude Agent SDK 를 설치합니다. (인터넷 필요, 1~2분)
echo   설치 전에 Claude 에 로그인되어 있어야 실제 모델이 동작합니다.
echo.
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo.
  echo   [X] 설치 실패. 인터넷 연결을 확인하세요.
  echo       설치 없이도 가짜 응답 모드로 실행할 수 있습니다.
  pause & exit /b 1
)
echo.
echo   설치 완료. START.bat 으로 실행하세요.
pause
