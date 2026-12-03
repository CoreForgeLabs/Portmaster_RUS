#Requires -Version 5.1
<#
  publish-release.ps1 - публикация сборки форка как GitHub Release через REST API.

  Что делает:
    1. Берёт артефакты из -ArtifactsDir, считает SHA-256 и размеры.
    2. Создаёт (или обновляет) релиз с тегом -Tag в нашем репозитории.
    3. Загружает артефакты как assets.
    4. Формирует манифест JSON (наш формат + совместимый с индексом обновлений Portmaster)
       и загружает его как asset manifest-<version>.json.
    5. Проверяет опубликованное по факту (scripts/verify-release.mjs): тег, состав ассетов,
       манифест, SHA-256 и размеры против дайджестов GitHub и локальных файлов.
    6. Печатает в stdout URL релиза (его разбирает sync-upstream.ps1).

  Токен ищется по порядку:
    -Token  ->  $env:PORTMASTER_RU_GH_TOKEN  ->  $env:GITHUB_TOKEN  ->
    файл DPAPI (-TokenFile)  ->  gh auth token (если установлен gh)

  Как положить токен в DPAPI-файл (один раз, от своего пользователя):
    powershell -NoProfile -File scripts\publish-release.ps1 -StoreToken -TokenFile work\state\gh-token.dpapi
  Файл шифруется DPAPI под текущего пользователя: другой пользователь и другая машина его не прочитают.
  Нужен classic PAT со scope "repo" (fine-grained: Contents=Read+Write на репозиторий форка).

  ПРИМЕЧАНИЕ ПРО ПРАВА: публикация релиза не требует администратора и UAC - это обычный HTTPS-запрос.

  ФЛАГИ ПРОВЕРОК (что чем отключается):
    -SkipVerify        выключает ТОЛЬКО встроенный вызов scripts/verify-release.mjs.
                       Проверки "тег на origin == собранный коммит" и "релиз находится
                       по тегу и не черновик" выполняются всегда: без них публикатор
                       вернул бы 0 при уехавшем теге и невидимом для канала релизе.
    -WhatIf            печатает план и ничего не меняет (релиз не создаётся, тег не
                       отправляется). Отказ по занятому номеру версии в этом режиме
                       только печатается как WHATIF, код возврата 0; реальный запуск
                       вернул бы 2.
    -ReplacePublished  разрешает публикацию поверх уже занятого номера версии, когда
                       тег или релиз указывают на ДРУГОЙ коммит. Без флага такой
                       запуск отказывается (код 2): тег пересоздаётся и уезжает в
                       origin с --force, ассеты перезаписываются - это подмена
                       сборки под тем же номером, а не обновление. Повторная
                       публикация ТОГО ЖЕ коммита (дозаливка после сбоя) разрешена
                       без флага: она идемпотентна.

   ЧЕГО ЖДАТЬ ПОСЛЕ ПУБЛИКАЦИИ. На канале community авто-проверки нет:
   service/core/update_config.go:219-220 (autoCheck := enableSoftwareUpdates() && officialChannel)
   гасит её, а community.Check вызывается только HTTP-эндпоинтом
   service/core/community_api.go:96. Публикация в GitHub сама по себе НЕ означает, что
   установки узнают о релизе - пользователь увидит его, только нажав "Проверить обновления"
   в настройках. Подробно: docs/UPDATE-CHANNEL.md, §3.1.1.

  Коды выхода:
    0  - успех (релиз опубликован, тег и релиз сверены по факту; с -SkipVerify -
         без вызова verify-release.mjs);
    2  - ошибка параметров/подготовки, до публикации дело не дошло (нет каталога,
         в каталоге нет артефактов .zip/.exe, нет токена, манифест не сериализуется,
         тег или релиз заняты другим коммитом и не передан -ReplacePublished);
    1  - необработанная ошибка на любом шаге публикации (throw: сеть, 4xx/5xx GitHub,
         тег не на том коммите, релиз не находится по тегу);
    15 - релиз опубликован, но проверка verify-release.mjs не прошла (см. FAIL в логе).
  В ассеты идут только файлы .zip и .exe из -ArtifactsDir; всё остальное (логи, txt)
  пропускается с записью в лог - иначе служебные файлы уезжали в релиз.
#>
param(
  [string]$Repo          = "",
  [string]$Owner         = "",
  [string]$RepoName      = "",
  [string]$Tag           = "",
  [string]$Commitish     = "",   # коммит, на который встанет тег (по умолчанию HEAD)
  [string]$Version       = "",
  [string]$UpstreamTag   = "",
  [string]$UpstreamVersion = "",
  [string]$Revision      = "1",
  [string]$ArtifactsDir  = "",
  [string]$WorkRoot      = "",
  [string]$TokenFile     = "",
  [string]$Token         = "",
  [string]$LogFile       = "",
  [string]$NotesFile     = "",
  [string]$Channel       = "stable-ru",
  [switch]$Draft,
  [switch]$Prerelease,
  [switch]$StoreToken,
  [switch]$SkipVerify,
  [switch]$ReplacePublished,
  [switch]$WhatIf
)

$ErrorActionPreference = "Stop"

# --- окружение ---------------------------------------------------------------
# Из Планировщика и из служебного контекста скрипт приходит с почти пустым
# окружением: нет ProgramFiles, LOCALAPPDATA, TEMP, HOME, иногда даже PATH и
# PATHEXT. Join-Path на $null падает, поэтому недостающее восстанавливаем из
# известных путей до любых обращений к $env:.
# SystemDrive нужен раньше остальных: Program Files и ProgramData лежат в его корне.
if (-not $env:SystemRoot)          { $env:SystemRoot = 'C:\Windows' }
if (-not $env:SystemDrive)         { $env:SystemDrive = ((Get-Location).Path.Substring(0,2)) }
if (-not $env:SystemDrive -or $env:SystemDrive -notmatch '^[A-Za-z]:$') { $env:SystemDrive = 'C:' }
if (-not $env:ProgramFiles)        { $env:ProgramFiles = Join-Path $env:SystemDrive 'Program Files' }
if (-not ${env:ProgramFiles(x86)}) { ${env:ProgramFiles(x86)} = Join-Path $env:SystemDrive 'Program Files (x86)' }
if (-not $env:ProgramData)         { $env:ProgramData = Join-Path $env:SystemDrive 'ProgramData' }
if (-not $env:USERPROFILE)         { $env:USERPROFILE = Join-Path $env:SystemDrive ('Users\' + [Environment]::UserName) }
if (-not $env:HOME)                { $env:HOME = $env:USERPROFILE }
if (-not $env:LOCALAPPDATA)        { $env:LOCALAPPDATA = Join-Path $env:USERPROFILE 'AppData\Local' }
if (-not $env:APPDATA)             { $env:APPDATA = Join-Path $env:USERPROFILE 'AppData\Roaming' }
if (-not $env:TEMP)                { $env:TEMP = Join-Path $env:LOCALAPPDATA 'Temp' }
if (-not $env:TMP)                 { $env:TMP = $env:TEMP }
if (-not $env:PATHEXT -or $env:PATHEXT -notmatch '(?i)(^|;)\.EXE(;|$)') { $env:PATHEXT = '.COM;.EXE;.BAT;.CMD' }
if (-not $env:PATH)                { $env:PATH = (Join-Path $env:SystemRoot 'system32') + ';' + $env:SystemRoot }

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

# --- git ---------------------------------------------------------------------
# Путь к git определяем явно: в служебном контексте (Task Scheduler, сервисный
# запуск) переменная PATHEXT может быть пуста, и тогда простое "git" не находится,
# хотя git.exe на месте. Все вызовы ниже идут через $script:GitExe.
$script:GitExe = ""
# Get-Command может вернуть НЕСКОЛЬКО git.exe (в Планировщике PATH шире, чем в нашей
# консоли). Тогда $__git.Source - это массив, и имя команды склеивалось в
# "C:\Program Files\Git\cmd\git.exe C:\Program Files\Git\cmd\git.exe" - git не
# запускался, скрипт падал с кодом 1 без записи в лог. Берём ровно первый путь.
$__git = @(Get-Command git -CommandType Application -ErrorAction SilentlyContinue)
if ($__git.Count -gt 0) { $script:GitExe = [string]$__git[0].Source }
if (-not $script:GitExe) {
  $__cands = @(
    (Join-Path $env:ProgramFiles "Git\cmd\git.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "Git\cmd\git.exe"),
    (Join-Path $env:LOCALAPPDATA "Programs\Git\cmd\git.exe")
  )
  foreach ($__c in $__cands) { if ($__c -and (Test-Path $__c)) { $script:GitExe = $__c; break } }
}
if (-not $script:GitExe -or -not (Test-Path -LiteralPath $script:GitExe)) { throw ("не найден git.exe: " + $script:GitExe) }

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# (нормализация окружения — в начале файла)

function Write-Log([string]$Message) {
  $line = "[" + (Get-Date -Format "yyyy-MM-dd HH:mm:ss") + "] " + $Message
  Write-Host $line
  if ($script:LogFile) { Add-Content -LiteralPath $script:LogFile -Value $line -Encoding UTF8 }
}
$script:LogFile = $LogFile

# --------------------------------------------------------------- DPAPI-токен ---
function Protect-TokenFile([string]$Path) {
  $secure = Read-Host -AsSecureString ("Вставьте GitHub token для " + $Owner + "/" + $RepoName)
  $dir = Split-Path $Path -Parent
  if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  (New-Object System.Management.Automation.PSCredential("gh", $secure)) | Export-Clixml -LiteralPath $Path
  Write-Log ("токен сохранён (DPAPI, только для " + [Environment]::UserName + "): " + $Path)
}

function Unprotect-TokenFile([string]$Path) {
  if (-not (Test-Path $Path)) { return "" }
  try {
    $cred = Import-Clixml -LiteralPath $Path
    return $cred.GetNetworkCredential().Password
  } catch {
    Write-Log ("не удалось расшифровать " + $Path + ": " + $_.Exception.Message)
    return ""
  }
}

# ------------------------------------------------------------ репозиторий ---
if (-not $Repo) {
  if (Test-Path (Join-Path $PSScriptRoot "..\go.mod")) { $Repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path }
  else { $Repo = (Get-Location).Path }
}
$Repo = (Resolve-Path $Repo).Path
if (-not $WorkRoot) { $WorkRoot = Join-Path (Split-Path $Repo -Parent) "work" }

if (-not $Owner -or -not $RepoName) {
  $remote = (& $script:GitExe -C $Repo remote get-url origin 2>$null)
  if ($remote -match "github\.com[:/]([^/]+)/([^/\s]+?)(\.git)?$") {
    if (-not $Owner)    { $Owner = $Matches[1] }
    if (-not $RepoName) { $RepoName = $Matches[2] }
  }
}
if (-not $Owner -or -not $RepoName) {
  Write-Log "не удалось определить owner/repo из git remote origin"
  exit 2
}
if (-not $Tag) { $Tag = (& $script:GitExe -C $Repo describe --tags --abbrev=0 2>$null) }
if (-not $Version) { $Version = ($Tag -replace "^v", "") }
if (-not $UpstreamVersion) { $UpstreamVersion = (($Version -split "-r")[0]) }
if (-not $UpstreamTag) { $UpstreamTag = "v" + $UpstreamVersion }
if (-not $ArtifactsDir) { $ArtifactsDir = Join-Path (Join-Path $WorkRoot "build") $UpstreamTag }
if (-not (Test-Path $ArtifactsDir)) { Write-Log ("нет каталога артефактов: " + $ArtifactsDir); exit 2 }
if (-not $TokenFile) { $TokenFile = Join-Path $WorkRoot "state\gh-token.dpapi" }

if ($StoreToken) { Protect-TokenFile $TokenFile; exit 0 }

# ------------------------------------------------------------------ токен -----
$resolved = ""
if ($Token)            { $resolved = $Token }
elseif ($env:PORTMASTER_RU_GH_TOKEN) { $resolved = $env:PORTMASTER_RU_GH_TOKEN }
elseif ($env:GITHUB_TOKEN) { $resolved = $env:GITHUB_TOKEN }
elseif (Test-Path $TokenFile) { $resolved = Unprotect-TokenFile $TokenFile }

if (-not $resolved) {
  $gh = Get-Command gh -ErrorAction SilentlyContinue
  if ($gh) {
    Write-Log "токен не найден в файле/env, пробую gh auth token"
    $t = (& $gh.Source auth token 2>$null)
    if ($t) { $resolved = ("" + $t).Trim() }
  }
}
if (-not $resolved) {
  # Последний источник — учётные данные git (Git Credential Manager): токен вообще
  # не нужно хранить, он берётся из хранилища Windows в момент запуска.
  # Запускаем git через Process, а не через конвейер PowerShell: конвейер в 5.1
  # не всегда доносит stdin до нативной программы (проверено — возвращал пусто).
  $gitExe = $script:GitExe
  if (-not $gitExe) {
    foreach ($cand in @("$env:ProgramFiles\Git\cmd\git.exe", "${env:ProgramFiles(x86)}\Git\cmd\git.exe", "$env:LOCALAPPDATA\Programs\Git\cmd\git.exe")) {
      if (Test-Path $cand) { $gitExe = $cand; break }
    }
  }
  if ($gitExe) {
    try {
      $psi = New-Object System.Diagnostics.ProcessStartInfo
      $psi.FileName = $gitExe
      $psi.Arguments = "credential fill"
      $psi.UseShellExecute = $false
      $psi.RedirectStandardInput = $true
      $psi.RedirectStandardOutput = $true
      $psi.RedirectStandardError = $true
      $psi.CreateNoWindow = $true
      $proc = [System.Diagnostics.Process]::Start($psi)
      $proc.StandardInput.Write("protocol=https" + [char]10 + "host=github.com" + [char]10 + [char]10)
      $proc.StandardInput.Close()
      $credOut = $proc.StandardOutput.ReadToEnd()
      $proc.WaitForExit(30000) | Out-Null
      foreach ($line in ($credOut -split "`n")) {
        if ($line -match "^password=(.+)$") { $resolved = $Matches[1].Trim() }
      }
      if ($resolved) { Write-Log "токен взят из git credential manager (на диске не хранится)" }
      else { Write-Log "git credential manager не отдал токен (нет сохранённых учётных данных GitHub?)" }
    } catch { Write-Log ("git credential manager: " + $_.Exception.Message) }
  }
}
if (-not $resolved) {
  Write-Log "НЕТ ТОКЕНА. Сохраните его: powershell -File publish-release.ps1 -StoreToken -TokenFile " + $TokenFile
  exit 2
}
Write-Log ("публикация " + $Tag + " в " + $Owner + "/" + $RepoName + " (версия " + $Version + ")")

$headers = @{
  "Authorization"        = "token " + $resolved
  "Accept"               = "application/vnd.github+json"
  "User-Agent"           = "portmaster-rus-release-script"
  "X-GitHub-Api-Version" = "2022-11-28"
}
$apiBase = "https://api.github.com/repos/" + $Owner + "/" + $RepoName
# Имя релиза: версия и ревизия. В теге ревизия есть всегда, а "Portmaster RUS 2.2.9" у трёх
# разных сборок выглядело одинаково - по имени нельзя было отличить r1 от r3.
$releaseName = "Portmaster RUS " + $Version + "-r" + $Revision

# ---------------------------------------------------------------- артефакты ---
$assets = @()
# В ассеты идут ТОЛЬКО файлы сборки: .zip (UI) и .exe (ядро). Раньше бралось всё,
# кроме manifest-* и *.log, и служебный build-stdout.txt из каталога сборки уезжал
# в релиз третьим ассетом - verify-release.mjs валит такой релиз (>2 артефактов).
foreach ($f in (Get-ChildItem -LiteralPath $ArtifactsDir -File | Sort-Object Name)) {
  if ($f.Name -like "manifest-*") { continue }
  if ($f.Extension -ne ".zip" -and $f.Extension -ne ".exe") {
    Write-Log ("  пропуск (не артефакт сборки): " + $f.Name + " " + $f.Length + " б")
    continue
  }
  $sha = Get-Sha256Hex $f.FullName
  $platform = "any"
  $installPath = ""
  $unpack = ""
  # Имя ассета в релизе — каноническое, а не имя файла из сборки (portmaster-ru-2.2.9.zip).
  # Так канал обновлений, установщик и verify-release.mjs видят одни и те же имена
  # (portmaster.zip, portmaster-core.exe) в каждом релизе, как в r1..r10.
  $assetName = $f.Name
  if ($f.Extension -eq ".zip") { $platform = "windows_amd64"; $installPath = "portmaster.zip"; $unpack = "zip"; $assetName = "portmaster.zip" }
  elseif ($f.Extension -eq ".exe") { $platform = "windows_amd64"; $installPath = "portmaster-core.exe"; $assetName = "portmaster-core.exe" }
  $assets += [pscustomobject]@{
    Name        = $assetName
    SourceName  = $f.Name
    Path        = $f.FullName
    Size        = $f.Length
    Sha256      = $sha
    Platform    = $platform
    InstallPath = $installPath
    Unpack      = $unpack
  }
  if ($assetName -ne $f.Name) { Write-Log ("  " + $f.Name + " -> " + $assetName + " " + $f.Length + " б sha256=" + $sha) }
  else { Write-Log ("  " + $f.Name + " " + $f.Length + " б sha256=" + $sha) }
}
if ($assets.Count -eq 0) { Write-Log ("в " + $ArtifactsDir + " нет артефактов"); exit 2 }

# ------------------------------------------------------------- changelog -------
$body = ""
if ($NotesFile -and (Test-Path $NotesFile)) {
  # Читаем через .NET: Get-Content добавляет к строке PSPath/ReadCount, и ConvertTo-Json
  # в PowerShell 5.1 сериализует её как объект {"value": ...} - GitHub отвечает 422.
  $body = [System.IO.File]::ReadAllText($NotesFile, [System.Text.Encoding]::UTF8).TrimStart([char]0xFEFF)
} else {
  $upCommit = ""
  try { $upCommit = (& $script:GitExe -C $Repo rev-parse --short $UpstreamTag 2>$null) } catch { $upCommit = "" }
  $lines = @()
  $lines += "## Portmaster RUS " + $Version
  $lines += ""
  $lines += "Русская сборка на базе апстрима **" + $UpstreamTag + "** (" + $upCommit + "), ревизия **r" + $Revision + "**."
  $lines += ""
  $lines += "### Что внутри"
  $lines += ""
  $lines += "| Файл | Куда ставится | Размер | SHA-256 |"
  $lines += "|---|---|---|---|"
  foreach ($a in $assets) {
    $target = $a.InstallPath
    if (-not $target) { $target = "-" }
    $lines += "| ``" + $a.Name + "`` | " + $target + " | " + $a.Size + " б | ``" + $a.Sha256.Substring(0,16) + "...`` |"
  }
  $lines += ""
  $lines += "### Установка"
  $lines += ""
  $lines += "1. Закрыть Portmaster, остановить службы: ``sc stop PortmasterCore`` и ``sc stop PortmasterKext``."
  $lines += "2. Заменить ``portmaster.zip`` и ``portmaster-core.exe`` в ``C:\Program Files\Portmaster``."
  $lines += "3. Запустить Portmaster, в навигации выбрать язык «Русский»."
  $lines += ""
  $lines += "Драйвер **не входит** в эту сборку и не заменяется: используется kext 2.1.2.0 из состава апстрима."
  $lines += ""
  $lines += "### Обновление с предыдущей версии"
  $lines += ""
  $lines += "Манифест канала: ``manifest-" + $Version + ".json`` (в этом же релизе). SHA-256 артефактов сверять по нему."
  $body = $lines -join ([string][char]10)
}

if (-not $UpstreamVersion) { $UpstreamVersion = (($Version -split "-r")[0]) }

# ---- что уже опубликовано под этим номером версии ----------------------------
# Раньше тег удалялся локально, пересоздавался и уезжал в origin с --force ДО того,
# как скрипт смотрел на существующий релиз. При повторной публикации того же номера
# версии тег молча переезжал на другой коммит, а ассеты релиза перезаписывались:
# получалась "та же версия" с другим содержимым. Поэтому сначала читаем, что есть,
# и только потом что-то меняем.
function Format-Sha([string]$Sha) {
  if (-not $Sha) { return "?" }
  return $Sha.Substring(0, [Math]::Min(7, $Sha.Length))
}
function Test-SameCommit([string]$A, [string]$B) {
  if (-not $A -or -not $B) { return $false }
  $a = $A.Trim().ToLowerInvariant()
  $b = $B.Trim().ToLowerInvariant()
  if ($a -eq $b) { return $true }
  # Полный и сокращённый SHA - один коммит: GitHub отдаёт target_commitish в обоих
  # видах, а git - в том, что попросили. Сравниваем по 7 символам, как в отчётах.
  if ($a.Length -ge 7 -and $b.Length -ge 7 -and $a.Substring(0, 7) -eq $b.Substring(0, 7)) { return $true }
  return $false
}

# GitHub при создании релиза ставит тег на target_commitish, а если его не передать —
# на вершину ветки по умолчанию (у нас development, то есть старый коммит).
# Поэтому тег готовим сами: аннотированный, ровно на том коммите, из которого собрано.
if (-not $Commitish) { $Commitish = (& $script:GitExe -C $Repo rev-parse HEAD 2>$null) }
if (-not $Commitish) { throw "не удалось определить коммит для тега (git rev-parse HEAD в $Repo)" }
$Commitish = ($Commitish -replace "\s", "")
if ($Commitish.Length -gt 40) { $Commitish = $Commitish.Substring(0, 40) }

# локальный тег (если он вообще есть)
$tagType = ""
try { $tagType = (& $script:GitExe -C $Repo cat-file -t $Tag 2>$null) } catch { $tagType = "" }
$localTagSha = ""
if ($tagType) { try { $localTagSha = (& $script:GitExe -C $Repo rev-parse ($Tag + "^{commit}") 2>$null) } catch { $localTagSha = "" } }
$localTagSha = ([string]$localTagSha).Trim()

# тот же тег на origin. У аннотированного тега ls-remote отдаёт SHA объекта тега, а не
# коммита, поэтому спрашиваем разыменованный ref, а обычный - только как запасной.
$remotePeeled = ""
$remoteRaw = ""
try { $remotePeeled = (& $script:GitExe -C $Repo ls-remote origin ("refs/tags/" + $Tag + "^{}") 2>$null) } catch { $remotePeeled = "" }
try { $remoteRaw = (& $script:GitExe -C $Repo ls-remote --tags origin ("refs/tags/" + $Tag) 2>$null) } catch { $remoteRaw = "" }
$remoteTagSha = ""
if ($remotePeeled) { $remoteTagSha = (([string]$remotePeeled).Trim() -split "\s+")[0] }
elseif ($remoteRaw) { $remoteTagSha = (([string]$remoteRaw).Trim() -split "\s+")[0] }
$remoteTagSha = ([string]$remoteTagSha).Trim()

# существующий релиз по тегу: эту же выборку используем ниже при обновлении описания
$existing = $null
try {
  $existing = Invoke-RestMethod -Uri ($apiBase + "/releases/tags/" + $Tag) -Headers $headers -Method Get -TimeoutSec 40
} catch {
  $existing = $null
}

# ---- отказ от подмены уже опубликованной сборки ------------------------------
$conflicts = @()
if ($remoteTagSha -and -not (Test-SameCommit $remoteTagSha $Commitish)) {
  $conflicts += ("тег " + $Tag + " уже стоит на origin на коммите " + (Format-Sha $remoteTagSha) + ", а собираем из " + (Format-Sha $Commitish))
}
if ($localTagSha -and -not (Test-SameCommit $localTagSha $Commitish)) {
  $conflicts += ("локальный тег " + $Tag + " указывает на " + (Format-Sha $localTagSha) + ", а собираем из " + (Format-Sha $Commitish))
}
if ($existing) {
  $existingCommitish = [string]$existing.target_commitish
  if ($existingCommitish -match '^[0-9a-fA-F]{7,40}$') {
    if (-not (Test-SameCommit $existingCommitish $Commitish)) {
      $conflicts += ("релиз " + $Tag + " уже опубликован (id " + $existing.id + ") с target_commitish " + (Format-Sha $existingCommitish) + ", а собираем из " + (Format-Sha $Commitish))
    }
  } else {
    # target_commitish бывает именем ветки: сравнивать с коммитом нечего, но тег на
    # origin уже сверен выше, поэтому этот случай отказом не считается.
    Write-Log ("  релиз " + $Tag + " уже есть (id " + $existing.id + "), target_commitish=" + $existingCommitish + " - не коммит, сверяю по тегу на origin")
  }
}
if ($conflicts.Count -gt 0) {
  foreach ($c in $conflicts) { Write-Log ("  ОТКАЗ: " + $c) }
  if ($ReplacePublished) {
    Write-Log "  -ReplacePublished: продолжаю, тег будет переставлен, ассеты релиза перезаписаны"
  } elseif ($WhatIf) {
    Write-Log "  WHATIF: реальный запуск отказался бы здесь с кодом 2 (нужен -ReplacePublished)"
  } else {
    Write-Log ("  отказ: номер версии " + $Version + " уже занят другой сборкой; осознанная замена - -ReplacePublished")
    exit 2
  }
} elseif ($existing -and -not $existing.draft) {
  Write-Log ("  пере-публикация того же коммита: ассеты релиза " + $Tag + " будут перезаписаны")
}

# ---- тег ----------------------------------------------------------------------
Write-Log ("тег " + $Tag + " ставится на коммит " + (Format-Sha $Commitish))
if ($WhatIf) {
  Write-Log ("  WHATIF: тег " + $Tag + " не создаётся и не отправляется")
} else {
  if ($tagType -and $tagType -eq "tag" -and (Test-SameCommit $localTagSha $Commitish)) {
    Write-Log ("  тег уже есть и указывает на нужный коммит")
  } else {
    if ($tagType) {
      Write-Log ("  пересоздаю тег (был " + $tagType + " на " + (Format-Sha $localTagSha) + ")")
      & $script:GitExe -C $Repo tag -d $Tag | Out-Null
    }
    & $script:GitExe -C $Repo tag -a $Tag $Commitish -m ("Portmaster RUS " + $Version + ": сборка из " + $Commitish) | Out-Null
    if ($LASTEXITCODE -ne 0) { throw ("не удалось создать тег " + $Tag + " на " + $Commitish) }
    Write-Log ("  создан аннотированный тег " + $Tag)
  }
  & $script:GitExe -C $Repo push origin ("refs/tags/" + $Tag) --force | Out-Null
  if ($LASTEXITCODE -ne 0) { throw ("не удалось отправить тег " + $Tag + " в origin") }
  Write-Log ("  тег отправлен в origin")
}

# ------------------------------------------------------- создание/обновление --
# $existing и $Commitish посчитаны выше, в блоке "что уже опубликовано": проверка
# занятого номера версии должна пройти до пересоздания тега, а не после.

if ($WhatIf) {
  Write-Log "WHATIF: релиз не создаётся, манифест не загружается"
  Write-Log ($body)
  exit 0
}

$rel = $null
if ($existing) {
  Write-Log ("релиз " + $Tag + " уже есть: " + $existing.html_url + " (обновляю описание)")
  $patch = @{ body = $body; name = $releaseName } | ConvertTo-Json -Depth 4
  $rel = Invoke-RestMethod -Uri ($apiBase + "/releases/" + $existing.id) -Headers $headers -Method Patch -Body ([Text.Encoding]::UTF8.GetBytes($patch)) -ContentType "application/json; charset=utf-8" -TimeoutSec 40
} else {
  $payload = @{
    target_commitish  = $Commitish
    tag_name          = $Tag
    name              = $releaseName
    body              = $body
    draft            = [bool]$Draft
    prerelease        = [bool]$Prerelease
  } | ConvertTo-Json -Depth 4
  $rel = Invoke-RestMethod -Uri ($apiBase + "/releases") -Headers $headers -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -ContentType "application/json; charset=utf-8" -TimeoutSec 60
  Write-Log ("релиз создан: " + $rel.html_url)

# Релиз, созданный не через веб-интерфейс, иногда приезжает черновиком: снимаем флаг,
# иначе канал обновлений его не увидит (ядро читает только опубликованные релизы).
if (-not $Draft -and $rel.draft) {
  Write-Log "  релиз приехал черновиком, снимаю флаг draft"
  $rel = Invoke-RestMethod -Uri ($apiBase + "/releases/" + $rel.id) -Headers $headers -Method Patch -Body ([Text.Encoding]::UTF8.GetBytes((@{ draft = $false } | ConvertTo-Json))) -ContentType "application/json; charset=utf-8" -TimeoutSec 40
  if ($rel.draft) { throw ("релиз " + $Tag + " остался черновиком: канал обновлений его не увидит") }
}
}

# ------------------------------------------------------------------- загрузка --
function Publish-Asset([string]$FilePath, [string]$Name) {
  $enc = [uri]::EscapeDataString($Name)
  $uploadUrl = ($rel.upload_url -replace "\{.*$", "") + "?name=" + $enc
  $bytes = [IO.File]::ReadAllBytes($FilePath)
  try {
    $res = Invoke-RestMethod -Uri $uploadUrl -Headers $headers -Method Post -Body $bytes -ContentType "application/octet-stream" -TimeoutSec 600
    Write-Log ("  загружено: " + $Name + " (" + $bytes.Length + " б)")
    return $res.browser_download_url
  } catch {
    Write-Log ("  ОШИБКА загрузки " + $Name + ": " + $_.Exception.Message)
    throw
  }
}

# перед повторной загрузкой убираем одноимённые assets из прошлой попытки
$existingAssets = @()
try { $existingAssets = (Invoke-RestMethod -Uri ($apiBase + "/releases/" + $rel.id + "/assets") -Headers $headers -Method Get -TimeoutSec 40) } catch { $existingAssets = @() }
foreach ($a in $assets) {
  $old = @($existingAssets | Where-Object { $_.name -eq $a.Name })
  foreach ($o in $old) {
    try { Invoke-RestMethod -Uri ($apiBase + "/releases/assets/" + $o.id) -Headers $headers -Method Delete -TimeoutSec 40 | Out-Null; Write-Log ("  удалён старый asset " + $a.Name) } catch { Write-Log ("  не удалось удалить старый asset " + $a.Name) }
  }
}

$urls = @{}
foreach ($a in $assets) { $urls[$a.Name] = Publish-Asset $a.Path $a.Name }

# ------------------------------------------------------------------ манифест --
$published = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$manifestArtifacts = @()
foreach ($a in $assets) {
  $u = $urls[$a.Name]
  if (-not $u) { $u = "" }
  $manifestArtifacts += [pscustomobject]@{
    filename    = $a.Name
    sha256      = $a.Sha256
    size        = $a.Size
    platform    = $a.Platform
    unpack      = $a.Unpack
    installPath = $a.InstallPath
    urls        = @($u)
  }
}

# Манифест: два набора полей в одном JSON.
#  1) наш формат (manifestVersion/channel/artifacts/...) для собственного установщика;
#  2) поля Name/Version/Published/Artifacts[{Filename,SHA256,URLs,Platform,Unpack,Version}] -
#     ровно схема service/updates/index.go из самого Portmaster, чтобы ядро могло читать
#     этот манифест как индекс обновлений, когда у канала появится свой URL и ключ подписи.
# У ordered-словаря PowerShell ключи регистронезависимы, поэтому "version" и "Version"
# в одном литерале запрещены - собираем JSON склейкой двух объектов.
# Манифест ОДНОЙ схемы, чтобы ни один парсер не спотыкался о ключи, различающиеся
# только регистром (ConvertFrom-Json в PowerShell 5.1 и encoding/json в Go сопоставляют
# поля без учёта регистра, поэтому "version" и "Version" рядом - плохая идея).
#   Name/Version/Published/Artifacts[{Filename,SHA256,URLs,Platform,Unpack,Version}] -
#     ровно схема service/updates/index.go из самого Portmaster (ядро сможет читать
#     этот файл как индекс обновлений, когда у канала появится свой URL и ключ);
#   RusManifest - наш блок: канал, тег, ревизия, апстрим, пути установки, размеры.
$indexArtifacts = @()
foreach ($a in $manifestArtifacts) {
  $indexArtifacts += [ordered]@{
    Filename = $a.filename
    SHA256   = $a.sha256
    URLs     = @($a.urls)
    Platform = $a.platform
    Unpack   = $a.unpack
    Version  = $Version
  }
}
$manifest = [ordered]@{
  Name      = "Portmaster RUS"
  Version   = $Version
  Published = $published
  Artifacts = $indexArtifacts
  RusManifest = [ordered]@{
    manifestVersion = 1
    channel         = $Channel
    tag             = $Tag
    revision        = [int]$Revision
    upstream        = [ordered]@{ tag = $UpstreamTag; version = $UpstreamVersion }
    releaseUrl      = $rel.html_url
    requires        = [ordered]@{ portmaster = $UpstreamVersion; kext = "2.1.2.0" }
    artifacts       = $manifestArtifacts
  }
}
$manifestJson = ($manifest | ConvertTo-Json -Depth 8)
# PowerShell 5.1 экранирует <, >, & как \u003c, \u003e, \u0026 - валидный JSON, но нечитаемый.
$manifestJson = $manifestJson.Replace("\u003e", ">").Replace("\u003c", "<").Replace("\u0026", "&")
# самопроверка: манифест обязан разбираться обратно
try { $null = $manifestJson | ConvertFrom-Json } catch { Write-Log ("ОШИБКА: манифест не является валидным JSON: " + $_.Exception.Message); exit 2 }
# Манифест загружается под теми же именами, что и в прошлый раз, а GitHub не разрешает
# два ассета с одинаковым именем: повторная публикация того же тега падала с 422
# Unprocessable Entity. Чистим манифестные ассеты прошлой попытки так же, как артефакты.
foreach ($__name in @(("manifest-" + $Version + ".json"), "manifest.json", ("channel-" + $Channel + ".json"))) {
  foreach ($__old in @($existingAssets | Where-Object { $_.name -eq $__name })) {
    try {
      Invoke-RestMethod -Uri ($apiBase + "/releases/assets/" + $__old.id) -Headers $headers -Method Delete -TimeoutSec 40 | Out-Null
      Write-Log ("  удалён старый asset " + $__name)
    } catch {
      Write-Log ("  не удалось удалить старый asset " + $__name)
    }
  }
}

$manifestPath = Join-Path $ArtifactsDir ("manifest-" + $Version + ".json")
# Только UTF-8 без BOM: Set-Content -Encoding UTF8 в PowerShell 5.1 добавляет метку BOM,
# а encoding/json в Go на ней падает ("invalid character 'ï'"), то есть наш же апдейтер
# не смог бы прочитать манифест. Пишем байты напрямую с UTF8Encoding($false).
[System.IO.File]::WriteAllText($manifestPath, $manifestJson, (New-Object System.Text.UTF8Encoding($false)))
$manifestUrl = Publish-Asset $manifestPath ("manifest-" + $Version + ".json")

# Постоянные адреса канала (одно и то же имя файла в каждом релизе):
#   https://github.com/<owner>/<repo>/releases/latest/download/manifest.json
#   https://github.com/<owner>/<repo>/releases/latest/download/channel-stable-ru.json
# Ими пользуется наш установщик/сайт, чтобы не знать номер версии заранее.
try {
  [void](Publish-Asset $manifestPath "manifest.json")
  [void](Publish-Asset $manifestPath ("channel-" + $Channel + ".json"))
} catch {
  Write-Log ("ВНИМАНИЕ: не удалось загрузить копии манифеста под постоянными именами: " + $_.Exception.Message)
}
Write-Log ("манифест: " + $manifestPath)

# Ветки channel/<канал> в репозитории нет и не заводится: постоянные адреса канала -
# это ассеты manifest.json и channel-<канал>.json, загруженные выше и доступные по
# /releases/latest/download/<имя>. Здесь был мёртвый блок: он проверял ветку через
# "git rev-parse -q --verify" в try/catch (такой вызов исключения не бросает),
# поэтому проверка не срабатывала никогда, а в лог каждый раз писалась строка
# "ветка канала channel/stable-ru: манифест складывается туда же".

# ------------------------------------------------------- проверка релиза ------
# API не ругался - это ещё не значит, что релиз целый. Проверяем результат по факту:
# скачиваем манифест из релиза, сверяем тег/ревизию/размеры и SHA-256 с дайджестами,
# которые посчитал GitHub, и, пока артефакты лежат на диске, - с локальными файлами.
# Проверка по факту сверяет локальные файлы с ассетами по ИМЕНАМ ассетов
# (portmaster.zip, portmaster-core.exe), а в каталоге сборки лежат файлы с
# версией в имени (portmaster-ru-2.2.9.zip). Собираем временный вид с
# каноническими именами (жёсткие ссылки, а если нельзя — копии) и проверяем его.
$publishViewDir = Join-Path ([System.IO.Path]::GetTempPath()) ("pmrus-verify-" + [guid]::NewGuid().ToString("N"))
$null = New-Item -ItemType Directory -Force -Path $publishViewDir
foreach ($a in $assets) {
  $dst = Join-Path $publishViewDir $a.Name
  # Имя файла в каталоге сборки (portmaster-ru-2.2.9.zip) и имя ассета (portmaster.zip)
  # не совпадают, поэтому вид собираем по каноническим именам. Жёсткая ссылка почти
  # бесплатна; если том не тот или ФС не умеет - копия.
  try { $null = New-Item -ItemType HardLink -Path $dst -Target $a.Path -ErrorAction Stop }
  catch { Copy-Item -LiteralPath $a.Path -Destination $dst -Force }
}

if (-not $SkipVerify) {
  $nodeExe = ""
  # Get-Command может вернуть массив (как и с git выше) - берём ровно первый путь.
  $__node = @(Get-Command node -CommandType Application -ErrorAction SilentlyContinue)
  if ($__node.Count -gt 0) { $nodeExe = [string]$__node[0].Source }
  if (-not $nodeExe) {
    foreach ($__cand in @((Join-Path $env:ProgramFiles "nodejs\node.exe"), (Join-Path $env:LOCALAPPDATA "Programs\nodejs\node.exe"))) {
      if ($__cand -and (Test-Path -LiteralPath $__cand)) { $nodeExe = $__cand; break }
    }
  }
  $verifyScript = Join-Path $PSScriptRoot "verify-release.mjs"
  if (-not $nodeExe -or -not (Test-Path -LiteralPath $verifyScript)) {
    Write-Log "ВНИМАНИЕ: проверить релиз нечем (нет node.exe или scripts\verify-release.mjs) - проверка пропущена"
  } else {
    Write-Log "проверяю опубликованный релиз по факту"
    # node печатает в UTF-8, а PowerShell читает stdout дочернего процесса в кодировке
    # консоли (OEM/cp866) - без этого кириллица в логе превращается в мусор.
    $__prevOutEnc = [Console]::OutputEncoding
    $__prevErrPref = $ErrorActionPreference
    $__prevToken = $env:GITHUB_TOKEN
    try {
      [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
      # Проверка ходит в GitHub API. Без токена расходуется анонимный лимит (60 запросов
      # в час на адрес), который к моменту публикации уже выбран, и проверка падает с
      # 403 "API rate limit exceeded" - релиз при этом в порядке. Передаём токен.
      if ($resolved) { $env:GITHUB_TOKEN = $resolved }
      # ErrorActionPreference=Stop превращает любую запись node в stderr в terminating
      # error: публикатор завершался кодом 1, обрывая лог на этой строке, вместо кода 15
      # с текстом причины. На время вызова stderr не должен валить скрипт.
      $ErrorActionPreference = "Continue"
      $verifyOut = & $nodeExe $verifyScript --tag $Tag --dir $publishViewDir --commitish $Commitish 2>&1
      $verifyCode = $LASTEXITCODE
    } finally {
      $ErrorActionPreference = $__prevErrPref
      [Console]::OutputEncoding = $__prevOutEnc
      if ($null -ne $__prevToken) { $env:GITHUB_TOKEN = $__prevToken } else { Remove-Item Env:\GITHUB_TOKEN -ErrorAction SilentlyContinue }
    }
    foreach ($__line in @($verifyOut)) { Write-Log ("  " + [string]$__line) }
    if ($verifyCode -ne 0) {
      Write-Log ("ОШИБКА: релиз " + $Tag + " опубликован, но проверка не прошла (код " + $verifyCode + "). Смотри FAIL выше.")
      exit 15
    }
  }
}

# ---- тег и релиз по факту ------------------------------------------------------
# Эти проверки НЕ отключаются -SkipVerify: флаг выключает только вызов
# scripts/verify-release.mjs. Уехавший тег и релиз, который не находится по тегу
# (черновик, второй релиз с тем же тегом), ломают канал обновлений независимо от
# того, сверяли мы ассеты или нет. Раньше весь этот хвост попадал под -SkipVerify,
# и публикатор возвращал 0 при теге, уехавшем на другой коммит.
if ($publishViewDir -and (Test-Path -LiteralPath $publishViewDir)) { Remove-Item -LiteralPath $publishViewDir -Recurse -Force -ErrorAction SilentlyContinue }

# Тег на GitHub должен указывать на тот же коммит, из которого собраны артефакты.
# У аннотированного тега ls-remote отдаёт SHA объекта тега, а не коммита, поэтому
# спрашиваем сразу разыменованный ref (refs/tags/<tag>^{}) и только если его нет —
# берём обычный, чтобы сравнить хотя бы с объектом тега.
$remotePeeled = ""
$remoteRaw = ""
try { $remotePeeled = (& $script:GitExe -C $Repo ls-remote origin ("refs/tags/" + $Tag + "^{}") 2>$null) } catch { $remotePeeled = "" }
try { $remoteRaw = (& $script:GitExe -C $Repo ls-remote --tags origin ("refs/tags/" + $Tag) 2>$null) } catch { $remoteRaw = "" }
$remoteCommit = ""
if ($remotePeeled) { $remoteCommit = (([string]$remotePeeled).Trim() -split "\s+")[0] }
elseif ($remoteRaw) { $remoteCommit = (([string]$remoteRaw).Trim() -split "\s+")[0] }
if (-not $remoteCommit) { throw ("тег " + $Tag + " не найден на origin") }
if (-not (Test-SameCommit $remoteCommit $Commitish)) {
  throw ("тег " + $Tag + " на origin указывает на " + (Format-Sha $remoteCommit) + ", а собран из " + (Format-Sha $Commitish))
}
Write-Log ("  тег " + $Tag + " -> коммит " + (Format-Sha $Commitish) + " (на origin)")

# Поиск релиза по тегу должен возвращать именно этот релиз: если тег пересоздавали,
# GitHub какое-то время отдаёт 404 и публикатор мог создать второй релиз с тем же тегом.
$byTag = $null
try { $byTag = Invoke-RestMethod -Uri ($apiBase + "/releases/tags/" + $Tag) -Headers $headers -Method Get -TimeoutSec 40 } catch { $byTag = $null }
if (-not $byTag) { throw ("релиз не находится по тегу " + $Tag + ": канал обновлений его не увидит") }
if ($byTag.id -ne $rel.id) { throw ("по тегу " + $Tag + " находится другой релиз (id " + $byTag.id + ", публиковали " + $rel.id + ")") }
if ($byTag.draft) { throw ("релиз " + $Tag + " помечен черновиком") }
Write-Log ("  релиз находится по тегу: id " + $byTag.id)

Write-Log "проверка тега и релиза по факту: OK"

Write-Log ("готово. релиз: " + $rel.html_url)
Write-Output $rel.html_url
exit 0