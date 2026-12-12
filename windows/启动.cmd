@echo off
chcp 65001 >nul
setlocal DisableDelayedExpansion
cd /d "%~dp0"
set "TRAILPACK_DATA=%~dp0用户数据"
:run
"%~dp0服务程序\Trailpack.exe"
set "result=%errorlevel%"
if "%result%"=="0" exit /b 0
if "%result%"=="2" goto problem
if "%result%"=="-1073741510" exit /b 0
echo 服务意外结束，五秒后重启。
timeout /t 5 /nobreak >nul
goto run
:problem
echo 请核对上方提示。若服务已在运行，只需分享当前公网地址。
pause
exit /b 2
