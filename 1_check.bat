@echo off
chcp 65001 >nul
title TEAMGEN - 환경 점검
cd /d "%~dp0"
echo.
echo   TEAMGEN 환경 점검
echo   ----------------------------------------
node --version >nul 2>&1
if errorlevel 1 (
  echo   [X] Node.js 없음 - https://nodejs.org 에서 LTS 설치
  pause & exit /b 1
)
for /f "delims=" %%v in ('node --version') do echo   Node.js : %%v
node -e "const{DatabaseSync}=require('node:sqlite');new DatabaseSync(':memory:');console.log('   SQLite  : 사용 가능')" 2>nul || echo   SQLite  : 사용 불가 (Node 22.5 이상 필요)
if exist node_modules\@anthropic-ai\claude-agent-sdk (echo   SDK     : 설치됨) else (echo   SDK     : 없음 - 가짜 응답 모드)
echo.
echo   점검 완료. START.bat 으로 실행하세요.
pause
