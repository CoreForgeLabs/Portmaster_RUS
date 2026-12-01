#Requires -Version 5.1
<#
  install-task.ps1 - регистрация еженедельной задачи в Планировщике Windows.

  Никакого администратора и UAC не нужно: задача создаётся в пространстве текущего
  пользователя (\PortmasterRUS\), запускается от него же, в его сеансе.

  ЗАПУСК:
    powershell -NoProfile -ExecutionPolicy Bypass -File ci\install-task.ps1 -WhatIf
    powershell -NoProfile -ExecutionPolicy Bypass -File ci\install-task.ps1 -Time "10:00" -Day Sunday
    powershell -NoProfile -ExecutionPolicy Bypass -File ci\install-task.ps1 -RunNow
    powershell -NoProfile -ExecutionPolicy Bypass -File ci\install-task.ps1 -Unregister

  ЧТО НАСТРАИВАЕТСЯ (важно для «машина была выключена»):
    StartWhenAvailable = true   - пропущенный запуск выполнится при первой возможности;
    AtLogOn + задержка 10 мин    - «догоняющий» прогон после включения/входа;
    MultipleInstances  = IgnoreNew - второй прогон не наложится на первый;
    ExecutionTimeLimit = 2 часа  - зависший прогон снимается;
    RestartCount       = 1       - один повтор через 15 минут при сбое;
    DisallowStartIfOnBatteries = false - на ноутбуке задача не «залипнет».

  Идемпотентность обеспечивает сам sync-upstream.ps1: если для последнего тега
  апстрима сборка уже есть, он выходит с кодом 2, ничего не делая.
#>
param(
  [string]$TaskName    = "SyncUpstream",
  [string]$TaskPath    = "\PortmasterRUS\",
  [string]$ScriptPath  = "",
  [string]$Repo        = "C:\Users\Low\Desktop\DEV\Portmaster_RUS\rus-fork",
  [string]$Time        = "10:00",
  [ValidateSet("Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday")]
  [string]$Day         = "Sunday",
  [int]$LogonDelayMinutes = 10,
  [switch]$Unregister,
  [switch]$RunNow,
  [switch]$WhatIf
)

$ErrorActionPreference = "Stop"
Import-Module ScheduledTasks -ErrorAction Stop

function Write-Step([string]$m) { Write-Host ("[install-task] " + $m) }

if (-not $ScriptPath) {
  $candidate = Join-Path $PSScriptRoot "sync-upstream.ps1"
  if (Test-Path $candidate) { $ScriptPath = $candidate }
  else { $ScriptPath = Join-Path $Repo "scripts\sync-upstream.ps1" }
}
if (-not $WhatIf -and -not $Unregister -and -not (Test-Path $ScriptPath)) {
  throw ("нет скрипта синхронизации: " + $ScriptPath)
}
$full = ""
if (Test-Path $ScriptPath) { $full = (Resolve-Path $ScriptPath).Path }

$existing = Get-ScheduledTask -TaskPath $TaskPath -TaskName $TaskName -ErrorAction SilentlyContinue

if ($Unregister) {
  if ($existing) { Unregister-ScheduledTask -TaskPath $TaskPath -TaskName $TaskName -Confirm:$false; Write-Step "задача удалена" }
  else { Write-Step "задачи нет, удалять нечего" }
  exit 0
}

$ps51 = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
$argument = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $full + '" -Repo "' + $Repo + '"'

$action = New-ScheduledTaskAction -Execute $ps51 -Argument $argument -WorkingDirectory (Split-Path $full -Parent)

$weekly = New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Day -At $Time
$logon  = New-ScheduledTaskTrigger -AtLogOn
$logon.Delay = "PT" + $LogonDelayMinutes + "M"

$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2) -RestartCount 1 -RestartInterval (New-TimeSpan -Minutes 15)
$settings.DisallowStartIfOnBatteries = $false
$settings.StopIfGoingOnBatteries     = $false
$settings.RunOnlyIfNetworkAvailable  = $false
$settings.WakeToRun                  = $false

$principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited

$desc = "Еженедельная синхронизация форка Portmaster RUS с апстримом safing/portmaster: слияние тега, словари, сборка, GitHub Release. Логи: work\logs."

if ($WhatIf) {
  Write-Step "WHATIF. Была бы создана задача:"
  Write-Step ("  имя:       " + $TaskPath + $TaskName)
  Write-Step ("  действие:  " + $ps51 + " " + $argument)
  Write-Step ("  триггеры:  " + $Day + " " + $Time + "; при входе в систему + " + $LogonDelayMinutes + " мин")
  Write-Step "  настройки: StartWhenAvailable=true, IgnoreNew, лимит 2 ч, повтор 1 раз через 15 мин"
  Write-Step ("  существует сейчас: " + [bool]$existing)
  exit 0
}

if ($existing) {
  Write-Step "задача уже есть, обновляю"
  Set-ScheduledTask -TaskPath $TaskPath -TaskName $TaskName -Action $action -Trigger @($weekly, $logon) -Settings $settings -Principal $principal -Description $desc | Out-Null
} else {
  $t = New-ScheduledTask -Action $action -Trigger @($weekly, $logon) -Settings $settings -Principal $principal -Description $desc
  Register-ScheduledTask -TaskPath $TaskPath -TaskName $TaskName -InputObject $t | Out-Null
  Write-Step "задача создана"
}

$info = Get-ScheduledTask -TaskPath $TaskPath -TaskName $TaskName
Write-Step ("состояние: " + $info.State)
Write-Step ("проверить вручную: Get-ScheduledTaskInfo -TaskPath '" + $TaskPath + "' -TaskName '" + $TaskName + "'")
Write-Step ("запустить сейчас: Start-ScheduledTask -TaskPath '" + $TaskPath + "' -TaskName '" + $TaskName + "'")

if ($RunNow) {
  Start-ScheduledTask -TaskPath $TaskPath -TaskName $TaskName
  Write-Step "задача запущена"
}

exit 0
