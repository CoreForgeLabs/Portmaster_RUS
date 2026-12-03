#Requires -RunAsAdministrator
<#
  deploy.ps1 — установка собранных portmaster.zip и portmaster-core.exe в C:\Program Files\Portmaster.

  Запуск (от администратора):
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\deploy.ps1
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\deploy.ps1 -ZipOnly
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\deploy.ps1 -CoreOnly

  Артефакты по умолчанию берутся из ..\work:
    portmaster-ru-2.2.9.zip, portmaster-core-2.2.9-ru.exe
  Резервные копии заменяемых файлов: ..\work\backup\install\<имя>.<метка времени>.bak
  Коды выхода: 0 - установлено и служба отвечает; 2 - сбой, файлы откачены из .bak,
  служба поднята; 3 - сбой и откат не удался (нужно вмешательство).
  Драйвер portmaster-kext.sys НЕ трогается: 2.1.2.0 из состава 2.2.9 исправляет BSOD 0xD1.
#>
param(
  [string]$Zip  = "",
  [string]$Core = "",
  [string]$Target = "C:\Program Files\Portmaster",
  [switch]$ZipOnly,
  [switch]$CoreOnly,
  [switch]$NoRestart
)

# --- окружение ---------------------------------------------------------------
# В служебном контексте (Планировщик, пустое окружение) PATHEXT может быть пуст
# или содержать только .CPL — тогда PowerShell не запускает .exe («Невозможно
# выполнить программу»), а без system32 в PATH внешние программы не находятся.
# Чиним оба до первого вызова внешних программ.
$__reqExts = @('.COM', '.EXE', '.BAT', '.CMD')
$__exts = @()
if ($env:PATHEXT) { $__exts = @($env:PATHEXT -split ';' | Where-Object { $_ }) }
foreach ($__e in $__reqExts) { if ($__exts -notcontains $__e) { $__exts += $__e } }
if (($__exts -join ';') -ne $env:PATHEXT) { $env:PATHEXT = ($__exts -join ';') }
if (-not $env:SystemRoot)   { $env:SystemRoot = 'C:\Windows' }
if (-not $env:SystemDrive)  { $env:SystemDrive = 'C:' }
if (-not $env:ProgramFiles) { $env:ProgramFiles = Join-Path $env:SystemDrive 'Program Files' }
if (-not $env:ProgramData)  { $env:ProgramData = Join-Path $env:SystemDrive 'ProgramData' }
if (-not $env:USERPROFILE)  { $env:USERPROFILE = Join-Path $env:SystemDrive ('Users\' + [Environment]::UserName) }
if (-not $env:HOME)         { $env:HOME = $env:USERPROFILE }
if (-not $env:LOCALAPPDATA) { $env:LOCALAPPDATA = Join-Path $env:USERPROFILE 'AppData\Local' }
if (-not $env:TEMP)         { $env:TEMP = Join-Path $env:LOCALAPPDATA 'Temp' }
$__sysPath = Join-Path $env:SystemRoot 'system32'
if (-not $env:PATH) { $env:PATH = $__sysPath + ';' + $env:SystemRoot }

# PSModulePath: в пустом окружении (задача Планировщика, агент, дочерний процесс без
# родительских переменных) PowerShell не находит свои модули, и Get-FileHash падает с
# CommandNotFoundException - сборка обрывается на подсчёте SHA-256 уже после успешного
# go build. Восстанавливаем путь к модулям явно.
if (-not $env:PSModulePath) {
  $__pf = if ($env:ProgramFiles) { $env:ProgramFiles } else { 'C:\Program Files' }
  $__winPs = if ($env:SystemRoot) { $env:SystemRoot } else { 'C:\Windows' }
  $env:PSModulePath = (@(
    (Join-Path $__pf 'WindowsPowerShell\Modules'),
    (Join-Path $__winPs 'system32\WindowsPowerShell\v1.0\Modules')
  ) | Where-Object { Test-Path -LiteralPath $_ }) -join ';'
}

# SHA-256 без зависимости от модулей PowerShell: Get-FileHash живёт в
# Microsoft.PowerShell.Utility и в урезанном окружении недоступен - сборка обрывалась
# на подсчёте хеша уже после успешного go build. Считаем напрямую через .NET.
function Get-Sha256Hex([string]$Path) {
  $stream = $null
  $sha = $null
  try {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    $stream = [System.IO.File]::OpenRead($Path)
    return ([System.BitConverter]::ToString($sha.ComputeHash($stream)) -replace '-', '')
  } finally {
    if ($stream) { $stream.Dispose() }
    if ($sha) { $sha.Dispose() }
  }
}
elseif ($env:PATH -notlike ('*' + $__sysPath + '*')) { $env:PATH = $__sysPath + ';' + $env:PATH }

$ErrorActionPreference = "Stop"
$repo = Split-Path $PSScriptRoot -Parent
$work = Join-Path (Split-Path $repo -Parent) "work"
if (-not $Zip)  { $Zip  = Join-Path $work "portmaster-ru-2.2.9.zip" }
if (-not $Core) { $Core = Join-Path $work "portmaster-core-2.2.9-ru.exe" }
$ts = Get-Date -Format "yyyyMMdd-HHmmss"
$bk = Join-Path $work "backup\install"
$log = Join-Path $work "deploy-$ts.log"
New-Item -ItemType Directory -Force -Path $bk | Out-Null
function Log($m) { $l = "[{0}] {1}" -f (Get-Date -Format HH:mm:ss), $m; Write-Host $l; Add-Content -Path $log -Value $l -Encoding utf8 }

if (-not (Test-Path $Target)) { throw ("Portmaster не установлен: " + $Target) }
Log ("target=" + $Target)
$appBefore = (Get-Item (Join-Path $Target "portmaster.exe")).VersionInfo.FileVersion
$kextBefore = (Get-Item (Join-Path $Target "portmaster-kext.sys")).VersionInfo.FileVersion
Log ("before: portmaster.exe=" + $appBefore + " kext=" + $kextBefore)

$jobs = @()
if (-not $CoreOnly) { $jobs += @{ Src = $Zip;  Name = "portmaster.zip" } }
if (-not $ZipOnly)  { $jobs += @{ Src = $Core; Name = "portmaster-core.exe" } }
foreach ($j in $jobs) { if (-not (Test-Path $j.Src)) { throw ("нет артефакта: " + $j.Src) } }

# Сторож службы (задача Планировщика) поднимает ядро сам. Если его не остановить, он
# поднимет службу прямо посреди замены файлов: замена упрётся в «файл занят», а служба
# останется на старом бинаре при уже заменённом zip.
$wdTask = $null
try {
  $wdTask = Get-ScheduledTask -TaskPath "\PortmasterRUS\" -TaskName "PortmasterCoreWatchdog" -ErrorAction Ignore
  if ($wdTask -and $wdTask.State -eq "Running") {
    Stop-ScheduledTask -TaskPath "\PortmasterRUS\" -TaskName "PortmasterCoreWatchdog" -ErrorAction Stop
    Log "сторож службы остановлен"
  }
} catch { Log ("не удалось остановить сторожа: " + $_.Exception.Message) }

$replaced = @()
try {

# 1. остановить службу и приложение
# Штатная остановка занимает до 30 с (ядро снимает фильтры драйвера). Жёсткое
# убийство процесса оставляет драйвер «занятым», и следующий Start-Service
# упирается в таймаут SCM (ошибка 7009), поэтому сначала ждём штатной остановки.
$svc = Get-Service PortmasterCore -ErrorAction Ignore
if ($svc -and $svc.Status -ne "Stopped") {
  Log "stop PortmasterCore"
  Stop-Service PortmasterCore -Force -ErrorAction Continue
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    if ((Get-Service PortmasterCore).Status -eq "Stopped") { break }
  }
  Log ("service after stop = " + (Get-Service PortmasterCore).Status)
}
if ((Get-Service PortmasterCore -ErrorAction Ignore).Status -ne "Stopped") {
  Get-Process portmaster,portmaster-core -ErrorAction Ignore | ForEach-Object { Log ("kill " + $_.ProcessName + " pid=" + $_.Id); Stop-Process -Id $_.Id -Force -ErrorAction Continue }
  for ($i = 0; $i -lt 15; $i++) {
    Start-Sleep -Seconds 1
    if (-not (Get-Process portmaster-core -ErrorAction Ignore)) { break }
  }
}
Start-Sleep -Seconds 2

# 2. заменить файлы (с резервной копией)
foreach ($j in $jobs) {
  $dst = Join-Path $Target $j.Name
  if (Test-Path $dst) {
    $bak = Join-Path $bk ($j.Name + "." + $ts + ".bak")
    Copy-Item $dst $bak -Force
    Log ("backup " + $j.Name + " -> " + $bak)
    $replaced += [pscustomobject]@{ Name = $j.Name; Dst = $dst; Bak = $bak }
  }
  Copy-Item $j.Src $dst -Force
  $srcHash = Get-Sha256Hex $j.Src
  $dstHash = Get-Sha256Hex $dst
  $same = ($srcHash -eq $dstHash)
  Log ("replaced " + $j.Name + ": " + (Get-Item $dst).Length + " b, sha256 " + $srcHash.Substring(0,16) + ", совпадает=" + $same)
  if (-not $same) { throw ("хеш после копирования не совпал: " + $j.Name) }
}

# 3. поднять службу
if (-not $NoRestart) {
  $up = $false
  for ($attempt = 1; $attempt -le 3; $attempt++) {
    Log ("start attempt " + $attempt)
    try { Start-Service PortmasterCore -ErrorAction Stop } catch { Log ("start error: " + $_.Exception.Message) }
    for ($i = 0; $i -lt 30; $i++) {
      Start-Sleep -Seconds 2
      if ((Get-Service PortmasterCore).Status -ne "Running") { continue }
      try {
        $r = Invoke-WebRequest -Uri "http://127.0.0.1:817/api/v1/config/options" -UseBasicParsing -TimeoutSec 3
        if ($r.StatusCode -eq 200) { $up = $true; Log ("API поднялся через " + ($i * 2 + 2) + " с (попытка " + $attempt + ")"); break }
      } catch { }
    }
    if ($up) { break }
    Log ("служба не поднялась с попытки " + $attempt + ", ждём 15 с")
    Start-Sleep -Seconds 15
  }
  # Раньше здесь было предупреждение и код выхода 0: deploy "успешно" завершался,
  # оставив машину со службой, которая не поднимается.
  if (-not $up) { throw "служба не поднялась: API не ответил за 3 попытки (около 90 с)" }
}
} catch {
$msg = $_.Exception.Message
Log ("СБОЙ: " + $msg)
if ($replaced.Count -eq 0) { Log "файлы ещё не заменялись, откатывать нечего" }
foreach ($b in $replaced) {
  if (Test-Path $b.Bak) {
    try { Copy-Item $b.Bak $b.Dst -Force -ErrorAction Stop; Log ("откат " + $b.Name + " <- " + $b.Bak) }
    catch { Log ("не удалось откатить " + $b.Name + ": " + $_.Exception.Message) }
  }
}
$svcBack = $false
try { Start-Service PortmasterCore -ErrorAction Stop; $svcBack = $true } catch { Log ("служба после отката не поднялась: " + $_.Exception.Message) }
if ($wdTask) { try { Start-ScheduledTask -TaskPath "\PortmasterRUS\" -TaskName "PortmasterCoreWatchdog" -ErrorAction Stop; Log "сторож службы запущен" } catch { } }
$s3 = Get-Service PortmasterCore -ErrorAction Ignore
Log ("после отката: PortmasterCore = " + $s3.Status + ", лог: " + $log)
# 2 - откатились и служба поднялась, 3 - откат не удался (нужен человек)
if ($svcBack) { exit 2 } else { exit 3 }
}

# 4. итог
if ($wdTask) { try { Start-ScheduledTask -TaskPath "\PortmasterRUS\" -TaskName "PortmasterCoreWatchdog" -ErrorAction Stop; Log "сторож службы запущен" } catch { } }
$s = Get-Service PortmasterCore -ErrorAction Ignore
Log ("service PortmasterCore = " + $s.Status)
$drv = Get-CimInstance Win32_SystemDriver -Filter "Name='PortmasterKext'" -ErrorAction Ignore
if ($drv) { Log ("driver PortmasterKext = " + $drv.State) }
Log ("kext version = " + (Get-Item (Join-Path $Target "portmaster-kext.sys")).VersionInfo.FileVersion)
Log ("log: " + $log)
Log "=== deploy done ==="
exit 0
