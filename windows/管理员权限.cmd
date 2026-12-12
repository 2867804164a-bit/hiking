@echo off
chcp 65001 >nul
setlocal DisableDelayedExpansion
cd /d "%~dp0"
set "TRAILPACK_DATA=%~dp0用户数据"
"%~dp0服务程序\Trailpack.exe" roles
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%
