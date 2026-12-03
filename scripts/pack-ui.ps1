#Requires -Version 5.1
<#
  pack-ui.ps1 — упаковка desktop\angular\dist в portmaster.zip.

  Почему не [IO.Compression.ZipFile]::CreateFromDirectory: на этой машине он пишет
  пути с обратными слэшами (assets\i18n\ru.json), а сервер UI в ядре ищет записи
  вида assets/i18n/ru.json. Из-за этого русский интерфейс молча откатывается на
  английский. Поэтому записи создаются вручную с нормализацией на "/".

  Запуск: powershell -NoProfile -ExecutionPolicy Bypass -File scripts\pack-ui.ps1 [-Out <путь>]
#>
param(
  [string]$Dist = "",
  [string]$Out = ""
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
if (-not $Dist) { $Dist = Join-Path $repo "desktop\angular\dist" }
# Версия в имени файла — из последнего нашего тега (v2.2.9-r13 -> 2.2.9), иначе 2.2.9:
# зашитая строка уезжала в имя артефакта при переходе на следующий апстрим.
$ver = "2.2.9"
$__git = @(Get-Command git -CommandType Application -ErrorAction SilentlyContinue)
if ($__git.Count -gt 0) {
  try {
    $__tag = (& ([string]$__git[0].Source) -C $repo describe --tags --abbrev=0 2>$null)
    if ($__tag -and $__tag -match '^v?(\d+\.\d+\.\d+)') { $ver = $Matches[1] }
  } catch { }
}
if (-not $Out)  { $Out  = Join-Path $work ("portmaster-ru-" + $ver + ".zip") }
function Log($m) { Write-Host ("[{0}] {1}" -f (Get-Date -Format HH:mm:ss), $m) }

if (-not (Test-Path $Dist)) { throw ("нет каталога сборки: " + $Dist) }
# Каталог без хвостового слэша: Substring($Dist.Length + 1) ниже съедал первый символ
# имени файла, если -Dist передан с "\" на конце ("\dist\" -> "ndex.html").
$DistRoot = [System.IO.Path]::GetFullPath($Dist)
if ($DistRoot.Length -gt 3) { $DistRoot = $DistRoot.TrimEnd([char[]]@('\', '/')) }
if (Test-Path $Out) { Remove-Item $Out -Force }
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$fsOut = [IO.File]::Open($Out, [IO.FileMode]::CreateNew)
$zip = New-Object System.IO.Compression.ZipArchive($fsOut, [System.IO.Compression.ZipArchiveMode]::Create)
foreach ($f in (Get-ChildItem -Path $Dist -Recurse -File | Sort-Object FullName)) {
  $rel = $f.FullName.Substring($DistRoot.Length).TrimStart([char[]]@('\', '/')).Replace("\", "/")
  $entry = $zip.CreateEntry($rel, [System.IO.Compression.CompressionLevel]::Optimal)
  $es = $entry.Open()
  $srcStream = [System.IO.File]::OpenRead($f.FullName)
  $srcStream.CopyTo($es)
  $srcStream.Dispose()
  $es.Dispose()
}
$zip.Dispose()
$fsOut.Dispose()

$z = [IO.Compression.ZipFile]::OpenRead($Out)
$entries = $z.Entries.Count
$wrong = @($z.Entries | Where-Object { $_.FullName -like "*\*" }).Count
$check = foreach ($name in @("assets/i18n/en.json", "assets/i18n/ru.json")) {
  $e = $z.GetEntry($name)
  if ($null -eq $e) { $name + "=MISSING" } else { $name + "=" + $e.Length }
}
$indexEntry = $z.GetEntry("index.html")
$indexOk = $false
if ($indexEntry) {
  $reader = New-Object System.IO.StreamReader($indexEntry.Open())
  $html = $reader.ReadToEnd()
  $reader.Close()
  $indexOk = $html -match "/ui/modules/portmaster/"
}
$z.Dispose()

Log ("zip: " + $Out)
Log ("записей=" + $entries + ", размер=" + (Get-Item $Out).Length + ", путей с обратным слэшем=" + $wrong)
Log ("словари: " + ($check -join ", "))
Log ("index.html с base-href: " + $indexOk)
if ($wrong -gt 0) { throw "в zip попали пути с обратными слэшами" }
if (($check -join "") -match "MISSING") { throw "в zip нет словарей assets/i18n" }
if (-not $indexOk) { throw "index.html без base-href /ui/modules/portmaster/" }
