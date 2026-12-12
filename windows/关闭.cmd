@echo off
setlocal DisableDelayedExpansion
set "TRAILPACK_STOP_ROOT=%~dp0"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $dir=-join [char[]](0x670D,0x52A1,0x7A0B,0x5E8F); & ([IO.Path]::Combine($env:TRAILPACK_STOP_ROOT,$dir,'StopService.exe')); exit $LASTEXITCODE"
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%
