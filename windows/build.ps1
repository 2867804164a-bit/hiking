param([string]$Runtime = "$env:TEMP/rf-base-110.zip")
$ErrorActionPreference='Stop'
$source=(Resolve-Path "$PSScriptRoot/..").Path
$version=(Get-Content -Raw "$source/VERSION").Trim()
if($version -notmatch '^\d+\.\d+\.\d+$'){throw 'Invalid VERSION'}
$dist=Join-Path $source 'dist'
$root=Join-Path $dist 'Ridgefold-Windows'
$folder=Join-Path $root '服务程序'
$manifest=Get-Content -Raw "$source/public/version.json"|ConvertFrom-Json
if($manifest.version -ne $version){throw 'Run python ci/version.py stamp before building'}
if(!(Test-Path $Runtime)){
 Invoke-WebRequest 'https://github.com/2867804164a-bit/hiking/releases/download/v1.0-windows-bundle/hiking-windows-bundle-v1.0.zip' -OutFile $Runtime
}
if((Get-FileHash $Runtime).Hash -ne '60FB1829C133D9D0B2A987551F30A75EB0D403F51CC9A71ACE151C68E7D89B8A'){throw 'Incorrect runtime archive'}
$lib=Join-Path $env:TEMP ('ridgefold-'+[guid]::NewGuid())
Expand-Archive -LiteralPath $Runtime -DestinationPath $lib
if(Test-Path $root){throw 'Use a clean dist directory to avoid including user data'}
New-Item -ItemType Directory -Path $folder,"$root/联网设置","$root/用户数据" | Out-Null
Copy-Item -LiteralPath "$source/VERSION" -Destination $root
Copy-Item -LiteralPath "$source/deploy" -Destination $root -Recurse
Copy-Item "$PSScriptRoot/*.cmd","$PSScriptRoot/使用说明.txt" -Destination $root
foreach($name in '固定域名','隧道令牌','ngrok令牌'){New-Item -ItemType File -Path "$root/联网设置/$name.txt" | Out-Null}
Copy-Item "$lib/trailpack/*.dll","$lib/trailpack/Trailpack.exe.config","$lib/trailpack/connector.tar.xz","$lib/trailpack/licenses" -Destination $folder -Recurse
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$files=Get-ChildItem -LiteralPath "$source/server" -Filter '*.cs' | Where-Object Name -ne 'StopService.cs' | ForEach-Object FullName
& $compiler /nologo /utf8output /codepage:65001 /optimize+ /platform:x64 /target:exe "/out:$folder\Trailpack.exe" "/reference:$folder\Jint.dll" "/reference:$folder\Acornima.dll" "/reference:$folder\System.Memory.dll" /reference:System.Numerics.dll /reference:System.Drawing.dll /reference:System.Web.dll /reference:System.Web.Extensions.dll /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll @files
if($LASTEXITCODE){throw 'compile'}
& $compiler /nologo /utf8output /codepage:65001 /optimize+ /platform:x64 /target:exe "/out:$folder\StopService.exe" /reference:System.Management.dll /reference:System.Web.Extensions.dll (Resolve-Path "$source/server/StopService.cs").Path (Resolve-Path "$source/server/Database.cs").Path
if($LASTEXITCODE){throw 'compile stop utility'}
foreach($js in @((Get-Item "$source/business.js")) + @(Get-ChildItem "$source/public" -Filter '*.js')){
 node --check $js.FullName
 if($LASTEXITCODE){throw $js.Name}
}
Copy-Item -LiteralPath "$source/business.js" -Destination "$folder/business.js" -Force
Add-Type -AssemblyName System.IO.Compression.FileSystem
$tmp="$folder/assets.$([guid]::NewGuid()).tmp"
[IO.Compression.ZipFile]::CreateFromDirectory("$source/public",$tmp)
[IO.File]::Move($tmp,"$folder/assets.zip",$true)
[IO.Compression.ZipFile]::CreateFromDirectory($root,"$dist/Ridgefold-Windows-x64.zip",[IO.Compression.CompressionLevel]::Optimal,$true)

$server=Join-Path $dist 'Ridgefold-Server'
if(Test-Path $server){throw 'Use a clean server output directory'}
New-Item -ItemType Directory $server|Out-Null
Copy-Item -LiteralPath "$source/VERSION",$folder -Destination $server -Recurse
[IO.Compression.ZipFile]::CreateFromDirectory($server,"$dist/Ridgefold-Server-Windows-x64.zip",[IO.Compression.CompressionLevel]::Optimal,$true)
Copy-Item -LiteralPath "$folder/assets.zip" -Destination "$dist/Ridgefold-Web.zip"
