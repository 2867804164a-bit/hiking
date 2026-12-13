#Requires -Version 7.2
param([string]$HostFolder="$PSScriptRoot/../dist/Ridgefold-Windows",[switch]$LiveSmoke)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$stage=Join-Path $env:TEMP ('ridgefold-test-'+[guid]::NewGuid().ToString('N'))
$root="$stage/主机"
$build="$stage/package/Ridgefold-Server"
$update="$PSScriptRoot/../deploy/update.ps1"
$zip="$stage/server.zip"
$dir="$root/用户数据"
$runtime="$root/服务程序"
$version='1.2.1'
[IO.Directory]::CreateDirectory("$root/联网设置")|Out-Null
[IO.Directory]::CreateDirectory($dir)|Out-Null
[IO.Directory]::CreateDirectory($build)|Out-Null
Copy-Item -LiteralPath "$HostFolder/启动.cmd","$HostFolder/服务程序" -Destination $root -Recurse
Copy-Item -LiteralPath $runtime -Destination $build -Recurse
Set-Content -LiteralPath "$root/VERSION" '1.2.0'
Set-Content -LiteralPath "$root/联网设置/固定域名.txt" 'https://test.invalid'
Set-Content -LiteralPath "$build/VERSION" $version
foreach($fixture in $build,$root){
    $web=[IO.Compression.ZipFile]::Open("$fixture/服务程序/assets.zip",'Update')
    try{
        if($web.GetEntry('version.json')){$web.GetEntry('version.json').Delete()}
        $entry=$web.CreateEntry('version.json')
        $writer=[IO.StreamWriter]::new($entry.Open())
        try{$writer.Write((@{version=(Get-Content -LiteralPath "$fixture/VERSION")}|ConvertTo-Json))}finally{$writer.Dispose()}
    }finally{$web.Dispose()}
}
[IO.Compression.ZipFile]::CreateFromDirectory("$stage/package",$zip)
$before=Get-FileHash "$root/联网设置/固定域名.txt"
$env:NGROK_AUTHTOKEN=''
$env:TRAILPACK_PUBLIC_ORIGIN='https://test.invalid'
$env:TRAILPACK_DATA=$dir
& "$runtime/Trailpack.exe" prepare $dir
$hash=(Get-FileHash -LiteralPath $zip).Hash
New-Item -ItemType Directory -Path "$dir/备份" -Force|Out-Null
Set-Content -LiteralPath "$dir/备份/old.sqlite" 'unrelated existing file'
try{ & $update -Root $root -Mode Test -Archive $zip -Sha256 ('0'*64);throw 'Bad checksum accepted' }
catch{if($_.Exception.Message -notmatch '包校验失败'){throw}}
& $update -Root $root -Mode Test -Archive $zip -Sha256 $hash
& $update -Root $root -Mode Update -Archive $zip -Sha256 $hash -LocalOnly
if((Get-Content "$root/VERSION") -ne '1.2.0'){throw 'Stopped server updated unexpectedly'}
if($LiveSmoke){
    $listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
    $listener.Start()
    $env:PORT=$listener.LocalEndpoint.Port
    $listener.Stop()
    try {
        $p=Start-Process -FilePath "$runtime/Trailpack.exe" -WindowStyle Hidden -PassThru
        Start-Sleep -Seconds 4
        if($p.HasExited){throw 'Could not launch test instance'}
        & $update -Root $root -Mode Update -Archive $zip -Sha256 $hash -LocalOnly
        if((Get-Content "$root/VERSION") -ne $version){throw 'Update failed'}
        & $update -Root $root -Mode Rollback -LocalOnly
        if((Get-Content "$root/VERSION") -ne '1.2.0'){throw 'Rollback failed'}
        if((Get-Content "$dir/版本更新/blocked") -ne $version){throw 'Rollback not pinned'}
        if((Get-FileHash "$root/联网设置/固定域名.txt").Hash -ne $before.Hash){throw 'Settings changed'}
    }finally{
        & "$runtime/StopService.exe"
    }
}
Write-Host 'PASS server package validation, backup and upgrade checks'
