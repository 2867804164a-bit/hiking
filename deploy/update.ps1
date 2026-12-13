#Requires -Version 7.2
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Root,
    [ValidateSet('Check','Test','Update','Watch','Rollback')][string]$Mode='Check',
    [ValidateRange(5,1440)][int]$IntervalMinutes=15,
    [string]$Archive, [string]$Sha256, [switch]$LocalOnly
)
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
# Trailpack writes all maintenance output, including snapshot paths, as UTF-8 on every locale.
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$Root=(Resolve-Path -LiteralPath $Root).Path
$app=Join-Path $Root '服务程序'
$data=Join-Path $Root '用户数据'
$store=Join-Path $data '版本更新'
$assetName='Ridgefold-Server-Windows-x64.zip'
if($Archive -and ($Mode -notin 'Update','Test' -or $Sha256 -notmatch '^[a-fA-F0-9]{64}$')){throw '手动包仅支持 Test 或 Update，并须提供 -Sha256'}
if($LocalOnly -and $Mode -eq 'Watch'){throw '自动部署必须使用固定 HTTPS 入口'}
if($Archive){$Archive=(Resolve-Path -LiteralPath $Archive).Path}

function Read-Version([string]$path) {
    $value=[IO.File]::ReadAllText($path).Trim()
    if($value -notmatch '^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$'){throw '版本号无效'}
    [version]$value
}
function Write-Atomic([string]$path,[string]$value) {
    $temp=$path+'.'+[guid]::NewGuid().ToString('N')+'.tmp'
    [IO.File]::WriteAllText($temp,$value)
    [IO.File]::Move($temp,$path,$true)
}
function Invoke-GitHubDownload([string]$url,[string]$destination) {
    foreach($direct in $true,$false){
        try {
            if($destination){
                Invoke-WebRequest -NoProxy:$direct -Uri $url -OutFile $destination -TimeoutSec 240
                return
            }
            return Invoke-RestMethod -NoProxy:$direct -Headers @{'User-Agent'='Ridgefold-Host-Updater'} -Uri $url -TimeoutSec 40
        }catch{
            if(!$direct){throw '无法从 GitHub 读取正式版本。请检查网络或代理。'}
            Start-Sleep -Seconds 2
        }
    }
}
function Get-Stable {
    $api='https://api.github.com/repos/2867804164a-bit/hiking/releases/latest'
    $rel=Invoke-GitHubDownload $api
    if($rel.draft -or $rel.prerelease -or $rel.tag_name -cnotmatch '^v[0-9]+\.[0-9]+\.[0-9]+$'){throw '正式版本无效'}
    $files=@{}
    foreach($name in $assetName,'SHA256SUMS.txt'){
        $file=@($rel.assets|Where-Object name -CEQ $name)
        $expected='https://github.com/2867804164a-bit/hiking/releases/download/'+$rel.tag_name+'/'+$name
        if($file.Count -ne 1 -or $file[0].state -ne 'uploaded' -or $file[0].browser_download_url -cne $expected -or
           $file[0].digest -notmatch '^sha256:[0-9a-f]{64}$'){throw '正式版本缺少服务端或 SHA-256 校验值'}
        $files[$name]=$file[0]
    }
    @{Version=[version]$rel.tag_name.Substring(1);Files=$files}
}
function Get-Package($release,[string]$slot) {
    $zip="$slot/server.zip"
    if($Archive){
        Copy-Item -LiteralPath $Archive -Destination $zip
        if((Get-FileHash -LiteralPath $zip).Hash -ne $Sha256){throw '手动包校验失败'}
    }else{
        foreach($name in 'SHA256SUMS.txt',$assetName){
            $file=$release.Files[$name]
            $dest=if($name -eq $assetName){$zip}else{"$slot/sums.txt"}
            Invoke-GitHubDownload $file.browser_download_url $dest
            if(('sha256:'+(Get-FileHash -LiteralPath $dest).Hash) -ne $file.digest){throw 'GitHub 资产校验失败'}
        }
        $line=@(Get-Content -LiteralPath "$slot/sums.txt" | Where-Object {$_ -match '^[0-9a-f]{64}\s+\*?Ridgefold-Server-Windows-x64\.zip$'})
        if($line.Count -ne 1 -or $line[0].Substring(0,64) -ne $release.Files[$assetName].digest.Substring(7)){throw '版本校验清单不一致'}
    }
    $bundle=[IO.Compression.ZipFile]::OpenRead($zip)
    try {
        $size=0L
        foreach($entry in $bundle.Entries){
            $size+=$entry.Length
            if($size -gt 512MB -or $entry.FullName -notmatch '^Ridgefold-Server/(?:VERSION|服务程序/.*)?$' -or
              $entry.FullName -match '\\|:|\.\.|[. ](?:/|$)'){throw '服务包路径或大小不符合要求'}
        }
    } finally { $bundle.Dispose() }
    [IO.Compression.ZipFile]::ExtractToDirectory($zip,$slot)
    $candidate="$slot/Ridgefold-Server"
    $version=Read-Version "$candidate/VERSION"
    if(!$Archive -and $version -ne $release.Version){throw '版本与标签不一致'}
    $web=[IO.Compression.ZipFile]::OpenRead("$candidate/服务程序/assets.zip")
    try {
        $reader=[IO.StreamReader]::new($web.GetEntry('version.json').Open())
        try{$meta=($reader.ReadToEnd()|ConvertFrom-Json)}finally{$reader.Dispose()}
        if($meta.version -ne $version.ToString()){throw '服务端与网页版本不一致'}
    }finally{$web.Dispose()}
    $candidate
}
function Test-Running {
    [bool](Get-Process -Name Trailpack -ErrorAction SilentlyContinue | Where-Object Path -EQ (Join-Path $app 'Trailpack.exe'))
}
function Invoke-Database([string]$binary,[string]$folder,[string[]]$arguments) {
    $prior=$env:TRAILPACK_DATA
    try {
        $env:TRAILPACK_DATA=$folder
        $lines = & "$binary/Trailpack.exe" @arguments
        if($LASTEXITCODE){throw '数据库检查或迁移失败'}
        $lines
    } finally { $env:TRAILPACK_DATA=$prior }
}
function Save-Snapshot {
    # The maintenance CLI may print a short Windows path (RUNNER~1) or a
    # localized path. Only trust a newly created snapshot in our own folder.
    $dir=Join-Path $data '备份'
    [IO.Directory]::CreateDirectory($dir) | Out-Null
    $before=@(Get-ChildItem -LiteralPath $dir -File -Filter '*.sqlite' | ForEach-Object Name)
    Invoke-Database $app $data @('data','backup') | Out-Null
    $created=@(Get-ChildItem -LiteralPath $dir -File -Filter '*.sqlite' | Where-Object {
        $_.Name -notin $before -and $_.Length -gt 0 -and !($_.Attributes -band [IO.FileAttributes]::ReparsePoint)
    })
    if($created.Count -ne 1){throw '未能唯一识别本次数据库快照，请检查备份目录'}
    $created[0].FullName
}
function Test-Migration([string]$binary,[string]$slot) {
    $copy="$slot/预演"
    [IO.Directory]::CreateDirectory($copy)|Out-Null
    Copy-Item -LiteralPath (Save-Snapshot) -Destination "$copy/trailpack.sqlite"
    $counts=@(Invoke-Database $app $copy @('data','check')) | Where-Object {$_ -match '\s+\d+$'}
    if(!$counts){throw '未能读取数据量'}
    foreach($engine in $binary,$app){
        Invoke-Database $engine $copy @('prepare',$copy)|Out-Null
        $after=@(Invoke-Database $engine $copy @('data','check')) | Where-Object {$_ -match '\s+\d+$'}
        if($counts|Where-Object {$_ -notin $after}){throw '数据量变化，拒绝自动部署'}
    }
}
function Stop-HostService {
    if(Test-Running){
        & "$app/StopService.exe" | Out-Null
        if($LASTEXITCODE -or (Test-Running)){throw '停服未完成'}
    }
}
function Start-HostService([version]$version) {
    $origin=([IO.File]::ReadAllText("$Root/联网设置/固定域名.txt")).Trim().TrimEnd('/')
    if($origin -notmatch '^https://[a-zA-Z0-9.-]+(:[0-9]+)?$'){throw '缺少固定 HTTPS 地址'}
    $checkHeaders=@{'ngrok-skip-browser-warning'='1';'Cache-Control'='no-cache'}
    if($LocalOnly){
        $checkHeaders.Host=([uri]$origin).Authority
        $origin='http://127.0.0.1:'+([int]($env:PORT ?? '4786'))
    }
    $launcher=Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c 启动.cmd' -WorkingDirectory $Root -WindowStyle Hidden -PassThru
    $timeout=[datetime]::UtcNow.AddSeconds(100)
    do {
        Start-Sleep -Seconds 2
        if($launcher.HasExited){break}
        if(!(Test-Running)){continue}
        try {
            $request=@{Headers=$checkHeaders;TimeoutSec=8;NoProxy=$true;MaximumRedirection=0}
            $health=Invoke-RestMethod @request -Uri "$origin/api/health"
            if($health.ok -ne $true){continue}
            if($version -gt [version]'1.1.0'){
                $meta=Invoke-RestMethod @request -Uri "$origin/version.json"
                if($meta.version -ne $version.ToString()){continue}
            }
            return
        }catch{continue}
    }while([datetime]::UtcNow -lt $timeout)
    throw '新服务未能通过健康检查'
}

function Read-Slot([string]$file) {
    $id=[IO.File]::ReadAllText($file).Trim()
    if($id -notmatch '^\d{14}-[0-9a-f]{32}$'){throw '更新日志记录无效'}
    Join-Path $store $id
}
function Restore-Program([string]$slot) {
    $old=Read-Version "$slot/VERSION"
    if(Test-Path -LiteralPath "$slot/服务程序"){
        Stop-HostService
        if(Test-Path -LiteralPath $app){[IO.Directory]::Move($app,"$slot/失败程序")}
        [IO.Directory]::Move("$slot/服务程序",$app)
    }
    Write-Atomic "$Root/VERSION" $old
    if(!(Test-Running)){Start-HostService $old}
    [IO.File]::Delete("$store/pending")
    Write-Host "已保留当前用户库并恢复服务版本 $old"
}
function Invoke-Deployment {
    $local=Read-Version "$Root/VERSION"
    if($Mode -eq 'Check'){
        $release=Get-Stable
        Write-Host "本机 $local，最新正式版 $($release.Version)"
        return
    }
    if(Test-Path -LiteralPath "$store/pending"){
        if($Mode -eq 'Test'){throw '上次更新未完成'}
        Restore-Program (Read-Slot "$store/pending")
        return
    }
    if($Mode -ne 'Test' -and !(Test-Running)){
        if($Mode -ne 'Watch'){Write-Host '服务未运行，已跳过更新'}
        return
    }
    if(!(Test-Path -LiteralPath "$data/trailpack.sqlite" -PathType Leaf)){throw '缺少已有数据库'}
    $release=$null
    if(!$Archive -and $Mode -ne 'Rollback'){
        $release=Get-Stable
        if($Mode -ne 'Test' -and $release.Version -le $local){return}
        if($Mode -eq 'Watch' -and (Test-Path -LiteralPath "$store/blocked") -and $release.Version -le (Read-Version "$store/blocked")){return}
    }
    $id=(Get-Date -Format 'yyyyMMddHHmmss')+'-'+[guid]::NewGuid().ToString('N')
    $slot=Join-Path $store $id
    [IO.Directory]::CreateDirectory($slot)|Out-Null
    if($Mode -eq 'Rollback'){
        $previous=Read-Slot "$store/previous"
        $candidate="$slot/还原"
        [IO.Directory]::CreateDirectory($candidate)|Out-Null
        Copy-Item -LiteralPath "$previous/VERSION","$previous/服务程序" -Destination $candidate -Recurse
    }else{
        $candidate=Get-Package $release $slot
    }
    $next=Read-Version "$candidate/VERSION"
    if($Mode -notin 'Rollback','Test' -and $next -le $local){throw '手动更新必须使用更高版本'}
    $binary="$candidate/服务程序"
    foreach($file in 'StopService.exe','Trailpack.exe','business.js','assets.zip'){
        if(!(Test-Path -LiteralPath "$binary/$file" -PathType Leaf)){throw '服务端组件缺失'}
    }
    try{Test-Migration $binary $slot}
    catch{
        if($Mode -eq 'Watch'){Write-Atomic "$store/blocked" $next}
        throw
    }
    if($Mode -eq 'Test'){Write-Host "版本 $next 升级与回滚预演通过";return}
    if(!(Test-Running)){throw '预演期间服务已关闭'}
    if(!([IO.File]::ReadAllText("$Root/联网设置/固定域名.txt").Trim() -match '^https://[a-zA-Z0-9.-]+(:[0-9]+)?/?$')){throw '请先配置固定 HTTPS 地址'}
    Copy-Item -LiteralPath "$Root/联网设置" -Destination "$slot/联网设置" -Recurse
    Write-Atomic "$slot/VERSION" $local
    Write-Atomic "$store/pending" $id
    try {
        Stop-HostService
        $snapshot=Save-Snapshot
        Write-Atomic "$slot/备份路径.txt" $snapshot
        [IO.Directory]::Move($app,"$slot/服务程序")
        [IO.Directory]::Move($binary,$app)
        Write-Atomic "$Root/VERSION" $next
        Start-HostService $next
        Invoke-Database $app $data @('data','check')|Out-Null
        if($Mode -eq 'Rollback'){Write-Atomic "$store/blocked" $local}
        Write-Atomic "$store/previous" $id
        [IO.File]::Delete("$store/pending")
        Write-Host "已更新 $local → $next，健康检查通过。快照记录位于 $slot"
    }catch{
        $failure=$_
        try{if($Mode -ne 'Rollback'){Write-Atomic "$store/blocked" $next}}finally{Restore-Program $slot}
        throw $failure
    }
}
if(!(Test-Path -LiteralPath "$Root/启动.cmd" -PathType Leaf) -or !(Test-Path -LiteralPath $data -PathType Container)){
    throw 'Root 必须指向已部署的 Ridgefold 服务主目录'
}
if($Mode -eq 'Check'){Invoke-Deployment;return}
[IO.Directory]::CreateDirectory($store)|Out-Null
do {
    try{
        $guard=[IO.File]::Open("$store/update.lock",'OpenOrCreate','ReadWrite','None')
        try{Invoke-Deployment}finally{$guard.Dispose()}
    }catch{
        if($Mode -ne 'Watch'){throw}
        # Never persist request headers, download URLs or settings in the polling log.
        $msg=(Get-Date -Format s)+' 更新未完成，原版本 '+([IO.File]::ReadAllText("$Root/VERSION")).Trim()+'，异常类型 '+$_.Exception.GetType().Name
        Add-Content -LiteralPath "$store/更新日志.txt" -Value $msg
    }
    if($Mode -eq 'Watch'){Start-Sleep -Seconds ($IntervalMinutes*60)}
}while($Mode -eq 'Watch')
