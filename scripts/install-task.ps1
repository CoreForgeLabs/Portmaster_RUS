#Requires -Version 5.1
<#
  install-task.ps1 - регистрация еженедельной задачи в Планировщике Windows.

  Никакого администратора и UAC не нужно: задача создаётся в пространстве текущего
  пользователя (\PortmasterRUS\), запускается от него же, в его сеансе.

  ЗАПУСК:
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-task.ps1 -WhatIf
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-task.ps1 -Time "10:00" -Day Sunday
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-task.ps1 -RunNow
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-task.ps1 -Unregister

  ЧТО НАСТРАИВАЕТСЯ (важно для «машина была выключена»):
    StartWhenAvailable = true   - пропущенный запуск выполнится при первой возможности;
    AtLogOn + задержка 10 мин    - «догоняющий» прогон после включения/входа;
    MultipleInstances  = IgnoreNew - второй прогон не наложится на первый;
    ExecutionTimeLimit = 2 часа  - зависший прогон снимается;
    RestartCount       = 1       - один повтор через 15 минут при сбое;
    DisallowStartIfOnBatteries = false - на ноутбуке задача не «залипнет».

  Идемпотентность обеспечивает сам sync-upstream.ps1: если нового тега апстрима нет
  ИЛИ для последнего тега сборка уже есть, он выходит с кодом 0, ничего не делая
  ("нечего делать" - не ошибка: иначе задача Планировщика краснела бы каждую неделю).
  Коды sync-upstream.ps1 доходят до Планировщика как есть, без переприсваивания:
    0  - успех, в том числе "делать нечего";
    2  - грязное рабочее дерево (незакоммиченные изменения; обойти - -Force);
    10 - конфликт слияния (отчёт в work\logs\conflict-<тег>-<время>.md);
    11 - сбой git; 12 - сбой проверок i18n; 13 - сбой сборки;
    14 - уже идёт другой прогон (файл-замок); 15 - сбой публикации релиза.

  СТОРОЖ СЛУЖБЫ (по умолчанию регистрируется вместе с синхронизацией):
    \PortmasterRUS\PortmasterCoreWatchdog - раз в минуту от SYSTEM с Highest правами
    запускает scripts\core-watchdog.ps1: если служба PortmasterCore не Running, поднимает её,
    иначе выходит по 0. Задача от SYSTEM, поэтому её регистрация требует прав администратора:
    без них скрипт не падает, а честно пишет, что сторож не зарегистрирован (синхронизация
    при этом регистрируется как обычно). Пропустить сторожа: -SkipWatchdog.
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
  [string]$WatchdogTaskName = "PortmasterCoreWatchdog",
  [string]$WatchdogScriptPath = "",
  [switch]$SkipWatchdog,
  [switch]$Unregister,
  [switch]$RunNow,
  [switch]$WhatIf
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
elseif ($env:PATH -notlike ('*' + $__sysPath + '*')) { $env:PATH = $__sysPath + ';' + $env:PATH }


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

if (-not $WatchdogScriptPath) {
  $candidate = Join-Path $PSScriptRoot "core-watchdog.ps1"
  if (Test-Path $candidate) { $WatchdogScriptPath = $candidate }
  else { $WatchdogScriptPath = Join-Path $Repo "scripts\core-watchdog.ps1" }
}
$watchdogFull = ""
if (Test-Path $WatchdogScriptPath) { $watchdogFull = (Resolve-Path $WatchdogScriptPath).Path }

$existing = Get-ScheduledTask -TaskPath $TaskPath -TaskName $TaskName -ErrorAction SilentlyContinue
$existingWatchdog = Get-ScheduledTask -TaskPath $TaskPath -TaskName $WatchdogTaskName -ErrorAction SilentlyContinue

if ($Unregister) {
  if ($existing) { Unregister-ScheduledTask -TaskPath $TaskPath -TaskName $TaskName -Confirm:$false; Write-Step "задача синхронизации удалена" }
  else { Write-Step "задачи синхронизации нет, удалять нечего" }
  if ($existingWatchdog) { Unregister-ScheduledTask -TaskPath $TaskPath -TaskName $WatchdogTaskName -Confirm:$false; Write-Step "сторож службы удалён" }
  else { Write-Step "сторожа службы нет, удалять нечего" }
  exit 0
}

$ps51 = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
# Обёртка нужна только ради одного: Планировщик считает ненулевой код ошибкой и
# повторяет задачу. "Нечего делать" sync-upstream.ps1 уже сообщает кодом 0 сам,
# поэтому коды НЕ переприсваиваем - любой ненулевой код (2 = грязное дерево и т.д.)
# должен дойти до Планировщика и до Task Scheduler History как ошибка.
# Пути подставляются в одинарные кавычки (пробелы в путях больше не ломают запуск),
# одинарные кавычки внутри пути экранируются удвоением.
# Шаблон в одинарных кавычках: иначе PowerShell подставит переменные прямо при
# регистрации, и в задаче останется пустая подстановка.
$__innerTpl = @'
$__exe = '__FULL__'; $__repo = '__REPO__'; & $__exe -Repo $__repo; $__c = $LASTEXITCODE; if ($null -eq $__c) { $__c = 0 }; exit $__c
'@
$__inner = $__innerTpl.Replace("__FULL__", ($full -replace "'", "''")).Replace("__REPO__", ($Repo -replace "'", "''"))
$argument = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "' + $__inner + '"'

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
  if (-not $SkipWatchdog) {
    Write-Step "  сторож службы (нужны права администратора):"
    Write-Step ("    имя:       " + $TaskPath + $WatchdogTaskName)
    Write-Step ("    действие:  " + $ps51 + " -File " + $watchdogFull)
    Write-Step "    триггер:   каждую минуту, SYSTEM, Highest"
    Write-Step ("    существует сейчас: " + [bool]$existingWatchdog)
  }
  exit 0
}

# Создание папки в корне Планировщика требует прав администратора, поэтому если
# регистрация в \PortmasterRUS\ отклонена — пробуем корень \ (там задача обычного
# пользователя создаётся без UAC). Итоговый путь печатаем.
$candidates = @($TaskPath)
if ($TaskPath -ne "\") { $candidates += "\" }
$effectivePath = ""
$lastErr = ""
foreach ($path in $candidates) {
  try {
    $ex = Get-ScheduledTask -TaskPath $path -TaskName $TaskName -ErrorAction SilentlyContinue
    if ($ex) {
      Set-ScheduledTask -TaskPath $path -TaskName $TaskName -Action $action -Trigger @($weekly, $logon) -Settings $settings -Principal $principal | Out-Null
      Write-Step ("задача уже была в " + $path + ", обновлена")
    } else {
      $t = New-ScheduledTask -Action $action -Trigger @($weekly, $logon) -Settings $settings -Principal $principal
      Register-ScheduledTask -TaskPath $path -TaskName $TaskName -InputObject $t -Description $desc -ErrorAction Stop | Out-Null
      Write-Step ("задача создана в " + $path)
    }
    $effectivePath = $path
    break
  } catch {
    $lastErr = $_.Exception.Message
    Write-Step ("не вышло в " + $path + ": " + $lastErr)
  }
}
if (-not $effectivePath) { throw ("не удалось зарегистрировать задачу: " + $lastErr) }

# --------------------------------------------------------------- сторож службы ---
# Задача от SYSTEM, поэтому регистрация требует прав администратора. Отказ здесь не
# должен ронять установку синхронизации: сообщаем и идём дальше.
$watchdogRegistered = $false
if ($SkipWatchdog) {
  Write-Step "сторож службы пропущен (-SkipWatchdog)"
} elseif (-not $watchdogFull) {
  Write-Step ("нет скрипта сторожа: " + $WatchdogScriptPath + " - сторож пропущен")
} else {
  try {
    $wdAction = New-ScheduledTaskAction -Execute $ps51 -Argument ('-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $watchdogFull + '"')
    $wdTrigger = New-ScheduledTaskTrigger -Once -At ((Get-Date).AddMinutes(1)) -RepetitionInterval (New-TimeSpan -Minutes 1) -RepetitionDuration (New-TimeSpan -Days 3650)
    $wdSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5) -RestartCount 1 -RestartInterval (New-TimeSpan -Minutes 1)
    $wdSettings.DisallowStartIfOnBatteries = $false
    $wdSettings.StopIfGoingOnBatteries = $false
    $wdPrincipal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
    $wdDesc = "Поднимает службу PortmasterCore, если она не Running: без ядра драйвер блокирует весь трафик. Раз в минуту, от SYSTEM."
    $wdExisting = Get-ScheduledTask -TaskPath "\PortmasterRUS\" -TaskName $WatchdogTaskName -ErrorAction SilentlyContinue
    if ($wdExisting) {
      Set-ScheduledTask -TaskPath "\PortmasterRUS\" -TaskName $WatchdogTaskName -Action $wdAction -Trigger $wdTrigger -Settings $wdSettings -Principal $wdPrincipal | Out-Null
      Write-Step ("сторож службы обновлён: \PortmasterRUS\" + $WatchdogTaskName)
    } else {
      $wdTask = New-ScheduledTask -Action $wdAction -Trigger $wdTrigger -Settings $wdSettings -Principal $wdPrincipal
      Register-ScheduledTask -TaskPath "\PortmasterRUS\" -TaskName $WatchdogTaskName -InputObject $wdTask -Description $wdDesc -ErrorAction Stop | Out-Null
      Write-Step ("сторож службы создан: \PortmasterRUS\" + $WatchdogTaskName)
    }
    $watchdogRegistered = $true
  } catch {
    Write-Step ("сторож службы НЕ зарегистрирован (нужен запуск от администратора): " + $_.Exception.Message)
  }
}

$info = Get-ScheduledTask -TaskPath $effectivePath -TaskName $TaskName
Write-Step ("состояние: " + $info.State)
Write-Step ("сторож службы: " + $(if ($watchdogRegistered) { "зарегистрирован" } else { "НЕ зарегистрирован" }))
Write-Step ("полный путь задачи: " + $effectivePath + $TaskName)
Write-Step ("проверить вручную: Get-ScheduledTaskInfo -TaskPath '" + $effectivePath + "' -TaskName '" + $TaskName + "'")
Write-Step ("запустить сейчас: Start-ScheduledTask -TaskPath '" + $effectivePath + "' -TaskName '" + $TaskName + "'")
Write-Step ("удалить: powershell -File scripts\install-task.ps1 -TaskPath '" + $effectivePath + "' -Unregister")

if ($RunNow) {
  Start-ScheduledTask -TaskPath $effectivePath -TaskName $TaskName
  Write-Step "задача запущена"
}

exit 0
