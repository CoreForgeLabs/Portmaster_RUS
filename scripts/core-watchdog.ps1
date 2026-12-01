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