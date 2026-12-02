<#
  tidy-work.ps1 — уборка рабочего каталога 'work'.

  Каталог 'work' лежит рядом с репозиторием и в git не попадает, поэтому мусор в нём копится
  сам: старые сборки (по 44 МБ ядро + 1,7 МБ zip), бэкапы установки (по 44 МБ на файл),
  профили браузера и отладочные дампы CDP от UI-прогонов (сотни мегабайт), кэш Angular.

  Ничего не удаляется без -Apply: по умолчанию скрипт только показывает план.

  ЗАПУСК:
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\tidy-work.ps1
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\tidy-work.ps1 -Apply
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\tidy-work.ps1 -Apply -PurgeScratch
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\tidy-work.ps1 -Apply -PurgeScratch -PurgeCaches

  ЧТО СЧИТАЕТСЯ МУСОРОМ:
    - сборки в 'work\build', кроме '-KeepBuilds' последних (по номеру ревизии rN);
    - бэкапы установки в 'work\backup\install', кроме '-KeepBackupPairs' последних пар;
    - с -PurgeScratch: профили браузера и дампы CDP (cdp-*, bprof*, final-profiles), временные
      каталоги сборки zip (ziptmp-*), 'repo-scratch', 'test-*', содержимое 'work\tmp';
    - с -PurgeCaches: кэш Angular и старые артефакты UI ('desktop/angular/.angular', 'dist',
      'dist-lib') — пересоздаются следующей сборкой.

  Отчёты ('work/reports'), аудит ('work/audit'), логи ('work/logs') и состояние
  ('work/state') не трогаются никогда.

  Коды возврата: 0 — всё хорошо (в том числе «удалять нечего»), 1 — часть файлов не удалилась
  (заняты процессом), 2 — не найден каталог work.
#>
param(
  [string]$WorkRoot = "",
  [int]$KeepBuilds = 2,
  [int]$KeepBackupPairs = 2,
  [switch]$PurgeScratch,
  [switch]$PurgeCaches,
  [switch]$Apply
)

$ErrorActionPreference = 'Stop'

$repo = Split-Path $PSScriptRoot -Parent
if (-not $WorkRoot) { $WorkRoot = Join-Path (Split-Path $repo -Parent) 'work' }
if (-not (Test-Path -LiteralPath $WorkRoot)) {
  Write-Host ('не найден каталог work: ' + $WorkRoot)
  exit 2
}
# Полный путь без хвостового слэша — чтобы короткие пути в отчёте считались от корня
# work, а не от строки, которую передали в -WorkRoot (раньше Replace($WorkRoot + '\')
# зависел от того, есть ли слэш на конце, и давал пути вида "\build\r11").
# Корень диска (C:\) не трогаем: "C:" — уже не абсолютный путь.
$WorkRootFull = [System.IO.Path]::GetFullPath($WorkRoot)
if ($WorkRootFull.Length -gt 3) { $WorkRootFull = $WorkRootFull.TrimEnd([char[]]@('\', '/')) }

function Get-DirSize([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return 0 }
  $sum = (Get-ChildItem -Path $Path -Recurse -Force -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
  if ($sum) { return $sum }
  return 0
}

$plan = New-Object System.Collections.ArrayList
function Add-PlanItem([string]$Path, [long]$Size, [string]$Reason) {
  if (-not (Test-Path -LiteralPath $Path)) { return }
  [void]$plan.Add([pscustomobject]@{ Path = $Path; Size = $Size; Reason = $Reason })
}

# 1. Старые сборки
$buildRoot = Join-Path $WorkRoot 'build'
if (Test-Path -LiteralPath $buildRoot) {
  $builds = @(Get-ChildItem -LiteralPath $buildRoot -Directory -Force | Where-Object { $_.Name -match '^(r\d+|v2\.2\.9.*)$' })
  $sorted = @($builds | Sort-Object -Property @{ Expression = { if ($_.Name -match '^r(\d+)$') { [int]$Matches[1] } else { 0 } } }, Name -Descending)
  $drop = @($sorted | Select-Object -Skip $KeepBuilds)
  foreach ($d in $drop) { Add-PlanItem $d.FullName (Get-DirSize $d.FullName) ('сборка (оставляем ' + $KeepBuilds + ' последних)') }
}

# 2. Старые бэкапы установки: по KeepBackupPairs последних пар на каждый вид файла
$bkRoot = Join-Path $WorkRoot 'backup\install'
if (Test-Path -LiteralPath $bkRoot) {
  $files = @(Get-ChildItem -LiteralPath $bkRoot -File -Force | Where-Object { $_.Name -like '*.bak' })
  $groups = $files | Group-Object -Property { if ($_.Name -match '^(.+?)\.([^.]+)\.bak$') { $Matches[1] } else { $_.Name } }
  foreach ($g in $groups) {
    $keep = @($g.Group | Sort-Object -Property @{ Expression = { $_.Name } } -Descending | Select-Object -First $KeepBackupPairs)
    $keepNames = @($keep | ForEach-Object { $_.Name })
    foreach ($f in $g.Group) {
      if ($keepNames -contains $f.Name) { continue }
      Add-PlanItem $f.FullName $f.Length ('бэкап установки (оставляем ' + $KeepBackupPairs + ' последних)')
    }
  }
}

# 3. Черновики прогонов и браузерные профили
if ($PurgeScratch) {
  $scratchPatterns = @('cdp-*', 'bprof*', 'final-profiles', 'ziptmp-*', 'repo-scratch', 'test-*', 'drill-*')
  foreach ($p in $scratchPatterns) {
    # -Filter, а не -Path: -Path нельзя совмещать с -LiteralPath (параметр-сет
    # не разрешается, и при $ErrorActionPreference='Stop' падал весь -PurgeScratch).
    foreach ($d in @(Get-ChildItem -LiteralPath $WorkRoot -Filter $p -Directory -Force -ErrorAction SilentlyContinue)) {
      Add-PlanItem $d.FullName (Get-DirSize $d.FullName) 'черновик прогона (профили браузера, дампы CDP)'
    }
  }
  $tmp = Join-Path $WorkRoot 'tmp'
  if (Test-Path -LiteralPath $tmp) {
    foreach ($e in @(Get-ChildItem -LiteralPath $tmp -Force -ErrorAction SilentlyContinue)) {
      $sz = if ($e.PSIsContainer) { Get-DirSize $e.FullName } else { $e.Length }
      Add-PlanItem $e.FullName $sz 'временный файл в work/tmp'
    }
    foreach ($f in @(Get-ChildItem -LiteralPath $WorkRoot -File -Force -Filter '_tidy-*.ps1')) {
      Add-PlanItem $f.FullName $f.Length 'черновик уборки'
    }
  }
}

# 4. Кэш Angular и старые артефакты UI
if ($PurgeCaches) {
  foreach ($rel in @('desktop\angular\.angular', 'desktop\angular\dist', 'desktop\angular\dist-lib')) {
    $p = Join-Path $repo $rel
    Add-PlanItem $p (Get-DirSize $p) 'кэш/артефакт UI, пересоздаётся сборкой'
  }
}

$total = 0
foreach ($item in $plan) { $total += $item.Size }

Write-Host ''
Write-Host ('work: ' + $WorkRoot)
Write-Host ('режим: ' + $(if ($Apply) { 'УДАЛЕНИЕ' } else { 'просмотр (добавьте -Apply)' }))
Write-Host ''
if ($plan.Count -eq 0) {
  Write-Host 'удалять нечего: старых сборок, бэкапов и черновиков нет'
} else {
  Write-Host ('  {0,10}  {1}' -f 'размер', 'что удаляется')
  foreach ($item in ($plan | Sort-Object -Property Size -Descending)) {
    $short = $item.Path
    if ($short.StartsWith($WorkRootFull, [System.StringComparison]::OrdinalIgnoreCase)) { $short = $short.Substring($WorkRootFull.Length) }
    $short = $short.TrimStart([char[]]@('\', '/'))
    if (-not $short) { $short = $item.Path }
    Write-Host ('  {0,8:N1} МБ  {1}  [{2}]' -f ($item.Size / 1MB), $short, $item.Reason)
  }
  Write-Host ''
  Write-Host ('итого: {0:N0} объектов, {1:N1} ГБ' -f $plan.Count, ($total / 1GB))
}

if (-not $Apply) {
  Write-Host ''
  Write-Host 'ничего не удалено: повторите с -Apply'
  exit 0
}

$free0 = (Get-PSDrive C).Free
$failed = @()
$freed = 0
foreach ($item in $plan) {
  try {
    Remove-Item -LiteralPath $item.Path -Recurse -Force -ErrorAction Stop
    $freed += $item.Size
  } catch {
    $failed += $item.Path
    Write-Host ('не удалось: ' + $item.Path + ' — ' + $_.Exception.Message)
  }
}
$free1 = (Get-PSDrive C).Free

Write-Host ''
Write-Host ('удалено {0:N1} ГБ, свободно на C: {1:N1} ГБ -> {2:N1} ГБ' -f ($freed / 1GB), ($free0 / 1GB), ($free1 / 1GB))
if ($failed.Count -gt 0) {
  Write-Host ('не удалилось объектов: ' + $failed.Count + ' (скорее всего заняты процессом)')
  exit 1
}
exit 0
