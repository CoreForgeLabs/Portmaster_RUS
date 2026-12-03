#Requires -Version 5.1
<#
  core-watchdog.ps1 - сторож службы PortmasterCore.

  Зачем: драйвер Portmaster блокирует весь сетевой трафик, пока не запущено ядро.
  Поэтому остановленное (или упавшее) ядро означает не "нет фильтрации", а
  "нет интернета вообще". Задача Планировщика запускает этот скрипт раз в минуту:
  если служба не в состоянии Running - поднимаем её и пишем строку в лог.

  Скрипт намеренно ничего не останавливает, не перезапускает и не трогает файлы:
  только Start-Service. Служба не установлена - тихо выходим (0).

  Регистрация (от администратора):
    schtasks /Create /TN "\PortmasterRUS\PortmasterCoreWatchdog" /SC MINUTE /MO 1 ^
      /RU SYSTEM /RL HIGHEST /F ^
      /TR "powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"<путь>\core-watchdog.ps1\""

  Дополнительно у службы настроено восстановление средствами SCM:
    sc failure PortmasterCore reset= 86400 actions= restart/5000/restart/15000/restart/60000
#>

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
elseif ($env:PATH -notlike ('*' + $__sysPath + '*')) { $env:PATH = $__sysPath + ';' + $env:PATH }

$ErrorActionPreference = "Stop"

$logFile = "C:\ProgramData\Portmaster\watchdog.log"

function Write-WatchdogLog([string]$Message) {
  try {
    $line = "[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message
    Add-Content -LiteralPath $logFile -Value $line -Encoding utf8 -ErrorAction SilentlyContinue
  } catch {}
}

$svc = Get-Service -Name PortmasterCore -ErrorAction SilentlyContinue
if (-not $svc) { exit 0 }   # службы нет (другая версия установки) - не наше дело
if ($svc.Status -eq "Running") { exit 0 }

try {
  Start-Service -Name PortmasterCore -ErrorAction Stop
  Write-WatchdogLog ("started PortmasterCore (was " + $svc.Status + ")")
  exit 0
} catch {
  Write-WatchdogLog ("FAILED to start PortmasterCore: " + $_.Exception.Message)
  exit 1
}