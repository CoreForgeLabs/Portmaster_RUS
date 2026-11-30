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
$ErrorActionPreference = "Stop"
$repo = Split-Path $PSScriptRoot -Parent
$work = Join-Path (Split-Path $repo -Parent) "work"
if (-not $Dist) { $Dist = Join-Path $repo "desktop\angular\dist" }
if (-not $Out)  { $Out  = Join-Path $work "portmaster-ru-2.2.9.zip" }
function Log($m) { Write-Host ("[{0}] {1}" -f (Get-Date -Format HH:mm:ss), $m) }

if (-not (Test-Path $Dist)) { throw ("нет каталога сборки: " + $Dist) }
if (Test-Path $Out) { Remove-Item $Out -Force }
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$fsOut = [IO.File]::Open($Out, [IO.FileMode]::CreateNew)
$zip = New-Object System.IO.Compression.ZipArchive($fsOut, [System.IO.Compression.ZipArchiveMode]::Create)
foreach ($f in (Get-ChildItem -Path $Dist -Recurse -File | Sort-Object FullName)) {
  $rel = $f.FullName.Substring($Dist.Length + 1).Replace("\", "/")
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
