# Run from a checkout or an extracted Web source bundle.
[CmdletBinding()]
param([string]$OutputPath = (Join-Path $PSScriptRoot 'assets.zip'))

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$source = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../public')).Path
$target = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputPath)
if ($target.StartsWith($source + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Choose a destination outside public/.'
}
if (Test-Path -LiteralPath $target) {
    throw 'Output already exists. Choose a new -OutputPath to keep your previous build.'
}
foreach ($entry in 'index.html','app.js','mobile.js','android.webmanifest','ios.webmanifest','catalog.json','routes.json') {
    if (-not (Test-Path -LiteralPath (Join-Path $source $entry) -PathType Leaf)) {
        throw "Missing public/$entry"
    }
}
$routes = Get-Content -LiteralPath (Join-Path $source 'routes.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not $routes.Count -or ($routes | Group-Object id | Where-Object Count -gt 1)) {
    throw 'Expected a non-empty route catalog with unique route IDs.'
}
[IO.Compression.ZipFile]::CreateFromDirectory($source, $target)
Write-Output "Created $target ($($routes.Count) routes)"
