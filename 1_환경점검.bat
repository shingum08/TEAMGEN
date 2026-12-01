@echo off
chcp 65001 >nul
title TEAMGEN - 환경 점검
echo.
echo  TEAMGEN 환경 점검
echo  ------------------------------
node --version >nul 2>&1
if errorlevel 1 (
  echo  [실패] Node.js 가 설치되어 있지 않습니다.
  echo  https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행하세요.
  pause & exit /b 1
)
for /f "delims=" %%v in ('node --version') do echo  Node.js: %%v
node -e "require('node:sqlite')" >nul 2>&1
if errorlevel 1 (
  echo  [주의] node:sqlite 를 쓸 수 없습니다. Node 22.5 이상이 필요합니다.
) else (
  echo  SQLite: 사용 가능
)
if exist node_modules\@anthropic-ai\claude-agent-sdk (
  echo  Claude SDK: 설치됨
) else (
  echo  Claude SDK: 없음 ^(가짜 응답 모드로 실행됩니다. 2_설치.bat 실행 권장^)
)
echo.
echo  점검이 끝났습니다.
pause
