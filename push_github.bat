@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title TEAMGEN - GitHub 로 올리기
cd /d "%~dp0"

set REPO=shingum08/TEAMGEN
set BRANCH=master

echo.
echo  TEAMGEN 을 GitHub 로 올립니다.
echo  저장소: https://github.com/%REPO%
echo.
echo  GitHub 토큰이 필요합니다. (한 번만 입력하면 됩니다)
echo  Settings - Developer settings - Personal access tokens - Fine-grained tokens
echo   - Repository access: Only select repositories : %REPO%
echo   - Permissions: Contents = Read and write
echo.

set /p TOKEN=토큰을 붙여넣고 Enter: 
if "%TOKEN%"=="" echo  토큰이 비어 있습니다. & pause & exit /b 1

echo.
echo  [1/4] 저장소 확인...
powershell -NoProfile -Command ^
  "$h=@{Authorization='Bearer %TOKEN%';'User-Agent'='TEAMGEN'};" ^
  "try{ $r=Invoke-RestMethod -Headers $h -Uri 'https://api.github.com/repos/%REPO%'; Write-Host ('  저장소 있음: ' + $r.full_name) }" ^
  "catch{ Write-Host '  저장소 없음 - 새로 만듭니다';" ^
  "  $b=@{name='TEAMGEN';private=$false;description='AI 팀 메신저 - Run/Step 저널 기반';auto_init=$false}|ConvertTo-Json;" ^
  "  try{ $n=Invoke-RestMethod -Method Post -Headers $h -ContentType 'application/json' -Body $b -Uri 'https://api.github.com/user/repos'; Write-Host ('  생성됨: ' + $n.full_name) }" ^
  "  catch{ Write-Host ('  생성 실패: ' + $_.Exception.Message) } }"
if errorlevel 1 ( echo  토큰 또는 저장소 접근을 확인하세요. & pause & exit /b 1 )

echo.
echo  [2/4] 원격 주소 설정...
git remote remove origin >nul 2>&1
git remote add origin https://github.com/%REPO%.git

echo  [3/4] 푸시...
git -c credential.helper= push https://x-access-token:%TOKEN%@github.com/%REPO%.git %BRANCH%:%BRANCH%
if errorlevel 1 (
  echo.
  echo  [실패] 푸시에 실패했습니다. 토큰 권한(Contents: Read and write)을 확인하세요.
  pause & exit /b 1
)

echo  [4/4] 기본 브랜치 정리...
powershell -NoProfile -Command ^
  "$h=@{Authorization='Bearer %TOKEN%';'User-Agent'='TEAMGEN'};" ^
  "try{ Invoke-RestMethod -Method Patch -Headers $h -ContentType 'application/json' -Body '{\"default_branch\":\"%BRANCH%\"}' -Uri 'https://api.github.com/repos/%REPO%' | Out-Null }catch{}"

echo.
echo  완료: https://github.com/%REPO%
echo  이제 토큰을 폐기(Revoke)하세요: https://github.com/settings/tokens
echo.
set TOKEN=
pause
