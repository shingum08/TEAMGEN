@echo off
chcp 65001 >nul
title TEAMGEN
cd /d "%~dp0"

echo.
echo   ============================================
echo    TEAMGEN  -  AI 팀 메신저
echo   ============================================
echo.

node --version >nul 2>&1
if errorlevel 1 (
  echo   [!] Node.js 가 없습니다.
  echo.
  echo   1. https://nodejs.org 접속
  echo   2. LTS 버전 다운로드 후 설치 (계속 다음)
  echo   3. 설치가 끝나면 이 창을 닫고 START.bat 을 다시 실행
  echo.
  pause & exit /b 1
)

if not exist node_modules\@anthropic-ai\claude-agent-sdk (
  echo   [i] Claude SDK 가 없습니다. 가짜 응답 모드로 실행합니다.
  echo       실제 Claude 를 쓰려면 2_install.bat 을 실행하세요.
  echo.
)

echo   서버를 시작합니다. 브라우저가 자동으로 열립니다.
echo   이 창을 닫으면 TEAMGEN 이 종료됩니다.
echo.
node --no-warnings server/index.mjs
echo.
echo   서버가 종료되었습니다.
pause
