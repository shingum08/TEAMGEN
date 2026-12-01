@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title TEAMGEN - push to GitHub
cd /d "%~dp0"
set REPO=shingum08/TEAMGEN
set BRANCH=main
echo.
echo   Push TEAMGEN to https://github.com/%REPO%
echo.
echo   Need a GitHub token with Contents: Read and write
echo.
set /p TOKEN=Paste token then Enter: 
if "%TOKEN%"=="" goto EMPTY
echo.
echo   [1/3] Set remote
git remote remove origin >nul 2>&1
git remote add origin https://github.com/%REPO%.git
echo   [2/3] Push
git -c credential.helper= push https://x-access-token:%TOKEN%@github.com/%REPO%.git %BRANCH%:%BRANCH%
if errorlevel 1 goto FAIL
echo   [3/3] Done
echo.
echo   https://github.com/%REPO%
echo   Revoke your token now: https://github.com/settings/tokens
echo.
set TOKEN=
pause
exit /b 0
:EMPTY
echo   Token is empty.
pause
exit /b 1
:FAIL
echo.
echo   [X] Push failed. Check token permission: Contents = Read and write
pause
exit /b 1
