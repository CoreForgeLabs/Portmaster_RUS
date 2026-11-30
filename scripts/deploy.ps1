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
  }
  Copy-Item $j.Src $dst -Force
  $srcHash = (Get-FileHash $j.Src -Algorithm SHA256).Hash
  $dstHash = (Get-FileHash $dst -Algorithm SHA256).Hash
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
  if (-not $up) { Log "ВНИМАНИЕ: API не ответил за 3 попытки" }
}

# 4. итог
$s = Get-Service PortmasterCore -ErrorAction Ignore
Log ("service PortmasterCore = " + $s.Status)
$drv = Get-CimInstance Win32_SystemDriver -Filter "Name='PortmasterKext'" -ErrorAction Ignore
if ($drv) { Log ("driver PortmasterKext = " + $drv.State) }
Log ("kext version = " + (Get-Item (Join-Path $Target "portmaster-kext.sys")).VersionInfo.FileVersion)
Log ("log: " + $log)
Log "=== deploy done ==="
