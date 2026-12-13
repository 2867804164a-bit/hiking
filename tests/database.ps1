param([string]$Package = "$PSScriptRoot/../dist/Ridgefold-Windows/服务程序")
$ErrorActionPreference = 'Stop'
python -I -X utf8 "$PSScriptRoot/database.py" (Resolve-Path -LiteralPath $Package).Path
if ($LASTEXITCODE) { throw "Database migration tests failed ($LASTEXITCODE)" }
