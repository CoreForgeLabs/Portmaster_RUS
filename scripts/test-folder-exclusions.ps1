#Requires -RunAsAdministrator
<#
  test-folder-exclusions.ps1 — функциональная проверка filter/excludePaths на живой установке.

  Что делает:
   1) создаёт тестовую папку и копирует туда curl.exe;
   2) добавляет папку в filter/excludePaths в C:\ProgramData\Portmaster\config.json (без BOM),
      временно включает уровень логов debug;
   3) перезапускает службу PortmasterCore, ждёт API;
   4) запускает curl.exe из тестовой папки (должен обойти фильтр) и контрольный curl.exe
      из C:\Windows\System32 (должен фильтроваться как обычно);
   5) ищет в логе ядра строку "bypassing filtering for excluded connection";
   6) восстанавливает исходный config.json и перезапускает службу.

  Запуск: powershell -NoProfile -ExecutionPolicy Bypass -File scripts\test-folder-exclusions.ps1
#>
param(
  [string]$TestDir = "C:\PMExclTest",
  [string]$ConfigPath = "C:\ProgramData\Portmaster\config.json",
  [string]$LogDir = "C:\ProgramData\Portmaster\logs"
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
$repo = Split-Path $PSScriptRoot -Parent
$work = Join-Path (Split-Path $repo -Parent) "work"
New-Item -ItemType Directory -Force -Path $work, (Join-Path $work "backup") | Out-Null
$report = Join-Path $work "exclusions-test.log"
function Say($m) { $l = "[{0}] {1}" -f (Get-Date -Format HH:mm:ss), $m; Write-Host $l; Add-Content -Path $report -Value $l -Encoding utf8 }
function Write-ConfigNoBom($obj) {
  $json = $obj | ConvertTo-Json -Depth 20
  [IO.File]::WriteAllText($ConfigPath, $json, (New-Object Text.UTF8Encoding($false)))
}
function Set-ConfValue($obj, $name, $value) {
  # Имена ключей содержат "/", поэтому работаем через PSObject, а не через литералы свойств.
  if ($obj.PSObject.Properties.Name -contains $name) { $obj.$name = $value }
  else { $obj | Add-Member -NotePropertyName $name -NotePropertyValue $value -Force }
}

Say "=== проверка исключений по папке ==="
New-Item -ItemType Directory -Force -Path $TestDir | Out-Null
Copy-Item "C:\Windows\System32\curl.exe" (Join-Path $TestDir "curl.exe") -Force
Say ("тестовый бинарь: " + (Join-Path $TestDir "curl.exe") + " (" + (Get-Item (Join-Path $TestDir "curl.exe")).Length + " b)")

$backupCfg = Join-Path $work "backup\config.json.excl-test.bak"
Copy-Item $ConfigPath $backupCfg -Force
# Всё, что меняет живой config.json и службу, идёт в try: восстановление в finally
# выполняется ВСЕГДА (ошибка, Ctrl+C, провал проверки) - иначе в рабочем конфиге
# остаётся исключение на тестовую папку и debug-уровень логов.
$exitCode = 1
try {
$conf = [IO.File]::ReadAllText($ConfigPath) | ConvertFrom-Json
Set-ConfValue $conf "filter/excludePaths" @($TestDir)
Set-ConfValue $conf "core/log/level" "debug"
Stop-Service PortmasterCore -Force -ErrorAction Continue
Start-Sleep -Seconds 2
Write-ConfigNoBom $conf
Say "config.json обновлён (BOM не пишется)"

Start-Service PortmasterCore
$up = $false
for ($i = 0; $i -lt 60; $i++) {
  Start-Sleep -Seconds 2
  try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:817/api/v1/config/options" -UseBasicParsing -TimeoutSec 3
    if ($r.StatusCode -eq 200) { $up = $true; Say ("API поднялся через " + ($i * 2 + 2) + " с"); break }
  } catch { }
}
if (-not $up) { throw "API не ответил за 120 с после перезапуска службы" }

$logFile = Get-ChildItem $LogDir -Filter "*.log" -ErrorAction Ignore | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $logFile) { throw ("нет файла лога в " + $LogDir) }
Say ("лог ядра: " + $logFile.FullName + " (" + $logFile.Length + " b)")
$offset = $logFile.Length

Say "запуск исключённого: curl.exe из тестовой папки"
Start-Process -FilePath (Join-Path $TestDir "curl.exe") -ArgumentList "-s -m 10 -o NUL http://example.com" -NoNewWindow -Wait
Say "запуск контрольного: System32\curl.exe"
Start-Process -FilePath "C:\Windows\System32\curl.exe" -ArgumentList "-s -m 10 -o NUL http://example.org" -NoNewWindow -Wait
Start-Sleep -Seconds 5

$fs = [IO.File]::Open($logFile.FullName, "Open", "Read", "ReadWrite")
$fs.Position = $offset
$reader = New-Object IO.StreamReader($fs)
$new = $reader.ReadToEnd()
$reader.Close()
$fs.Close()
$hits = @(($new -split "\r?\n") | Where-Object { $_ -match "excluded" })
Say ("строк про исключение в логе: " + $hits.Count)
$hits | Select-Object -First 30 | ForEach-Object { Say ("  " + $_) }
$ctrl = @(($new -split "\r?\n") | Where-Object { $_ -match "System32" })
Say ("строк про System32 в том же промежутке: " + $ctrl.Count)
$ctrl | Select-Object -First 10 | ForEach-Object { Say ("  " + $_) }

if ($hits.Count -eq 0) { throw "в логе нет строк про обход фильтра - исключение папки не подтверждено" }
$exitCode = 0
} catch {
Say ("ОШИБКА: " + $_.Exception.Message)
$exitCode = 1
} finally {
# Восстановление живого конфига и службы - независимо от исхода проверки.
Copy-Item $backupCfg $ConfigPath -Force
[IO.File]::WriteAllText($ConfigPath, [IO.File]::ReadAllText($backupCfg), (New-Object Text.UTF8Encoding($false)))
Stop-Service PortmasterCore -Force -ErrorAction Continue
Start-Sleep -Seconds 2
try { Start-Service PortmasterCore -ErrorAction Continue } catch { Say ("не удалось поднять службу: " + $_.Exception.Message) }
Say "config.json восстановлен, служба перезапущена"
}
Say "=== готово ==="
exit $exitCode
