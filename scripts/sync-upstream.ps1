#Requires -Version 5.1
<#
  sync-upstream.ps1 - еженедельная локальная синхронизация форка Portmaster_RUS с апстримом.

  ЧТО ДЕЛАЕТ (одним прогоном, идемпотентно):
    1. Узнаёт последний релизный тег safing/portmaster (git ls-remote --tags).
    2. Сравнивает с состоянием в work\state\sync-state.json. Нет нового тега - выходит с кодом 0
       (это не ошибка: задача Планировщика не должна краснеть раз в неделю без повода).
    3. Создаёт ветку sync/<tag> от нашей ветки, делает git merge тега.
       Конфликт - откат (merge --abort), отчёт в work\logs\conflict-<tag>.md, код 10, уведомление.
    4. Досоздаёт отсутствующие ключи словарей: scripts\i18n-discover.mjs -> scripts\merge-i18n-frags.mjs.
    5. Проверки: verify-i18n-gate, gofmt, go build, go test (base/i18n, service/firewall), ngc через ng build.
    6. Собирает артефакты: scripts\build-all.ps1 (UI zip + ядро).
    7. Коммит, тег нашей сборки (например v2.2.9-r1), push в origin, вызов publish-release.ps1.
    8. Пишет состояние и лог, уведомляет тостом.

  ЗАПУСК ВРУЧНУЮ:
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\sync-upstream.ps1 -DryRun
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\sync-upstream.ps1
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\sync-upstream.ps1 -Tag v2.3.0
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\sync-upstream.ps1 -NoRelease -NoBuild

  КОДЫ ВОЗВРАТА:
    0  успех; в том числе "делать нечего" (нового тега нет или наша сборка уже есть).
       С -DryRun: план напечатан, ни одного изменения не внесено (строго read-only).
    2  рабочее дерево грязное (незакоммиченные изменения; обойти - -Force)
    10 конфликт слияния (нужно ручное разрешение)
    11 сбой git (fetch/commit/push)
    12 сбой проверок i18n
    13 сбой сборки
    14 не удалось взять блокировку (уже идёт другой прогон)
    15 сбой публикации релиза

  ВАЖНО: скрипт не трогает службы, драйверы и Program Files. Он только работает с git
  и складывает артефакты в work\build\<tag>.
#>
param(
  [string]$Repo            = "",
  [string]$Branch          = "ru-i18n-v2.2.9",
  [string]$UpstreamUrl     = "https://github.com/safing/portmaster.git",
  [string]$Tag             = "",
  [string]$FragmentDir     = "",
  [string]$WorkRoot        = "",
  [string]$LogDir          = "",
  [string]$StateFile       = "",
  [string]$TokenFile       = "",
  [string]$GoExe           = "",
  [string]$NodeExe         = "",
  [int]$MaxIdentical       = 40,
  [switch]$DryRun,
  [switch]$NoBuild,
  [switch]$NoRelease,
  [switch]$NoPush,
  [switch]$Force,
  [switch]$SkipTests,
  # -NoNotice убирает всплывающее уведомление: нужно для дрели, CI и запусков на
  # сервере, где тост некому показывать.
  [switch]$NoNotice
)

$ErrorActionPreference = "Stop"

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
  # $env:ProgramFiles / ProgramFiles(x86) / LOCALAPPDATA могут быть пусты (служебный
  # запуск): Join-Path с NULL бросает исключение, поэтому подставляем значения по
  # умолчанию - этот блок выполняется раньше нормализации окружения.
  $__pf   = if ($env:ProgramFiles) { $env:ProgramFiles } else { "C:\Program Files" }
  $__pf86 = if (${env:ProgramFiles(x86)}) { ${env:ProgramFiles(x86)} } else { "C:\Program Files (x86)" }
  $__lad  = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { Join-Path ("C:\Users\" + [Environment]::UserName) "AppData\Local" }
  $__cands = @(
    (Join-Path $__pf "Git\cmd\git.exe"),
    (Join-Path $__pf86 "Git\cmd\git.exe"),
    (Join-Path $__lad "Programs\Git\cmd\git.exe")
  )
  foreach ($__c in $__cands) { if ($__c -and (Test-Path $__c)) { $script:GitExe = $__c; break } }
}
if (-not $script:GitExe -or -not (Test-Path -LiteralPath $script:GitExe)) { throw ("не найден git.exe: " + $script:GitExe) }

$ProgressPreference    = "SilentlyContinue"

# ---------------------------------------------------------------- окружение --
# Планировщик может запустить процесс с пустым или урезанным окружением, поэтому
# обязательные переменные выставляем явно (та же логика, что в build-all.ps1).
if (-not $env:USERPROFILE) { $env:USERPROFILE = "C:\Users\" + [Environment]::UserName }
if (-not $env:HOME)        { $env:HOME = $env:USERPROFILE }
if (-not $env:LOCALAPPDATA){ $env:LOCALAPPDATA = Join-Path $env:USERPROFILE "AppData\Local" }
if (-not $env:TEMP)        { $env:TEMP = Join-Path $env:LOCALAPPDATA "Temp" }
if (-not $env:SystemRoot)  { $env:SystemRoot = "C:\Windows" }
if (-not $env:SystemDrive) { $env:SystemDrive = "C:" }
if (-not $env:ProgramFiles) { $env:ProgramFiles = Join-Path $env:SystemDrive "Program Files" }
if (-not $env:ProgramData)  { $env:ProgramData = Join-Path $env:SystemDrive "ProgramData" }
if (-not $env:PATHEXT -or $env:PATHEXT -notmatch '(?i)(^|;)\.EXE(;|$)')     { $env:PATHEXT = ".COM;.EXE;.BAT;.CMD;.VBS;.VBE;.JS;.JSE;.WSF;.WSH;.MSC" }
if (-not $env:ComSpec)     { $env:ComSpec = Join-Path $env:SystemRoot "System32\cmd.exe" }
if (-not $env:GOPATH)      { $env:GOPATH = Join-Path $env:USERPROFILE "go" }
if (-not $env:GOMODCACHE)  { $env:GOMODCACHE = Join-Path $env:GOPATH "pkg\mod" }
if (-not $env:GOCACHE)     { $env:GOCACHE = Join-Path $env:LOCALAPPDATA "go-build" }
if (-not $env:PATH)        { $env:PATH = (Join-Path $env:SystemRoot "system32") + ";" + $env:SystemRoot }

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
foreach ($p in @("C:\Program Files\Git\cmd", "C:\Program Files\nodejs", "C:\Program Files\Go\bin", "C:\Program Files\OpenSSH", (Join-Path $env:USERPROFILE "go\bin"))) {
  if ((Test-Path (Join-Path $p "git.exe")) -or (Test-Path (Join-Path $p "node.exe")) -or (Test-Path (Join-Path $p "go.exe")) -or (Test-Path (Join-Path $p "ssh.exe"))) {
    if ($env:PATH -notlike ("*" + $p + "*")) { $env:PATH = $p + ";" + $env:PATH }
  }
}

if (-not $Repo) {
  if (Test-Path (Join-Path $PSScriptRoot "..\go.mod")) { $Repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path }
  else { $Repo = (Get-Location).Path }
}
$Repo = (Resolve-Path $Repo).Path
# go, ng и build-all.ps1 работают от ТЕКУЩЕГО каталога. При запуске из другого места
# (Планировщик, ручной вызов из work\) go test падал с "directory prefix base\i18n does
# not contain main module": скрипт считал, что уже в репозитории. Переходим явно.
Set-Location -LiteralPath $Repo
if (-not $WorkRoot) { $WorkRoot = Join-Path (Split-Path $Repo -Parent) "work" }
if (-not $LogDir)   { $LogDir   = Join-Path $WorkRoot "logs" }
if (-not $StateFile){ $StateFile= Join-Path $WorkRoot "state\sync-state.json" }
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
New-Item -ItemType Directory -Force -Path (Split-Path $StateFile -Parent) | Out-Null

$stamp      = Get-Date -Format "yyyyMMdd-HHmmss"
$script:Log = Join-Path $LogDir ("sync-" + $stamp + ".log")
$LockFile   = Join-Path (Split-Path $StateFile -Parent) "sync.lock"
$NL         = [string][char]10

function Write-Log([string]$Message) {
  $line = "[" + (Get-Date -Format "yyyy-MM-dd HH:mm:ss") + "] " + $Message
  Write-Host $line
  Add-Content -LiteralPath $script:Log -Value $line -Encoding UTF8
}
function Write-Step([string]$Message) { Write-Log ("---- " + $Message) }

function Send-Notice([string]$Title, [string]$Text) {
  if ($NoNotice) { Write-Log ("уведомление подавлено (-NoNotice): " + $Title + " | " + $Text); return }
  # Тост без внешних модулей (BurntToast может быть не установлен).
  try {
    Add-Type -AssemblyName System.Windows.Forms | Out-Null
    Add-Type -AssemblyName System.Drawing | Out-Null
    $ni = New-Object System.Windows.Forms.NotifyIcon
    $ni.Icon = [System.Drawing.SystemIcons]::Information
    $ni.Visible = $true
    $ni.ShowBalloonTip(15000, $Title, $Text, [System.Windows.Forms.ToolTipIcon]::Info)
    Start-Sleep -Seconds 6
    $ni.Dispose()
  } catch {
    Write-Log ("уведомление не показано: " + $_.Exception.Message)
  }
}

function Fail([int]$Code, [string]$Message) {
  Write-Log ("ОШИБКА: " + $Message)
  Write-Log ("код выхода " + $Code + ", лог: " + $script:Log)
  Send-Notice "Portmaster RUS: синхронизация не удалась" ($Message + " | лог: " + (Split-Path $script:Log -Leaf))
  exit $Code
}

function Invoke-Git {
  param([string[]]$GitArgs, [switch]$AllowFail, [switch]$Quiet)
  # git пишет часть сообщений в stderr, а при $ErrorActionPreference = "Stop" любой
  # такой вывод через 2>&1 становится исключением. Ожидаемые "не найдено" (например,
  # git branch -D несуществующей ветки) обязаны давать код возврата, а не ронять скрипт.
  $__prevEap = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try { $out = & $script:GitExe -C $Repo @GitArgs 2>&1 }
  finally { $ErrorActionPreference = $__prevEap }
  $code = $LASTEXITCODE
  if (-not $Quiet) {
    foreach ($line in @($out)) { if ($null -ne $line) { Write-Log ("  git " + ($GitArgs -join " ") + " -> " + $line) } }
  }
  if ($code -ne 0 -and -not $AllowFail) {
    Fail 11 ("git " + ($GitArgs -join " ") + " завершился с кодом " + $code)
  }
  return [pscustomobject]@{ Code = $code; Output = (@($out) -join $NL) }
}

function Resolve-Exe([string]$Configured, [string]$Command, [string[]]$Fallbacks) {
  if ($Configured -and (Test-Path $Configured)) { return $Configured }
  $c = @(Get-Command $Command -ErrorAction SilentlyContinue)
  if ($c.Count -gt 0) { return [string]$c[0].Source }
  foreach ($f in $Fallbacks) { if ($f -and (Test-Path $f)) { return $f } }
  return ""
}

function Invoke-Tool([string]$Exe, [string[]]$ToolArgs, [string]$Where, [int]$FailCode) {
  Write-Log ("  > " + (Split-Path $Exe -Leaf) + " " + ($ToolArgs -join " "))
  # Нативная программа пишет ошибки в stderr, а при $ErrorActionPreference = "Stop"
  # PowerShell превращает первую такую строку в исключение: настоящий вывод теряется,
  # и в лог попадает обрывок вроде "# ./base/i18n/..." без причины. На время вызова
  # ослабляем режим (как в Invoke-Git) и уже потом сами решаем по коду возврата.
  $__prevEap = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try { $out = & $Exe @ToolArgs 2>&1 }
  finally { $ErrorActionPreference = $__prevEap }
  $code = $LASTEXITCODE
  foreach ($line in @($out)) { if ($null -ne $line) { Write-Log ("    " + $line) } }
  if ($code -ne 0) {
    # Код возврата сам по себе ничего не объясняет: у go/ng/node причина в тексте
    # вывода. Кладём хвост вывода в сообщение и в лог, иначе в логе остаётся только
    # "go test завершился с кодом 1" и настоящая причина теряется.
    $tail = @(@($out) | Where-Object { $_ -and ("$_" -notmatch "^System\.Management\.Automation\.RemoteException$") } | Select-Object -Last 8)
    Fail $FailCode ($Where + " завершился с кодом " + $code + "; вывод: " + (($tail | ForEach-Object { ("" + $_).Trim() }) -join " | "))
  }
  return (@($out) -join $NL)
}

# ------------------------------------------------------------------ блокировка -
if (Test-Path $LockFile) {
  $info = Get-Content -LiteralPath $LockFile -ErrorAction SilentlyContinue
  $pidOld = 0
  if ($info) { [void][int]::TryParse(("" + $info[0]).Trim(), [ref]$pidOld) }
  $alive = $false
  if ($pidOld -gt 0) { $alive = [bool](Get-Process -Id $pidOld -ErrorAction SilentlyContinue) }
  if ($alive) { Write-Log ("уже выполняется прогон pid=" + $pidOld); exit 14 }
  Write-Log "найден устаревший lock-файл, перезаписываю"
}
("" + $PID) | Set-Content -LiteralPath $LockFile -Encoding ASCII
try {

# -------------------------------------------------------------------- состояние
$state = $null
if (Test-Path $StateFile) {
  try { $state = Get-Content -LiteralPath $StateFile -Raw -Encoding UTF8 | ConvertFrom-Json } catch { Write-Log "state-файл повреждён, начинаю с чистого" }
}
if (-not $state) {
  $state = New-Object psobject
  Add-Member -InputObject $state -MemberType NoteProperty -Name lastUpstreamTag -Value ""
  Add-Member -InputObject $state -MemberType NoteProperty -Name history -Value @()
}
if (-not ($state.PSObject.Properties.Name -contains "history")) {
  Add-Member -InputObject $state -MemberType NoteProperty -Name history -Value @()
}
Write-Step "старт: repo=$Repo branch=$Branch log=$script:Log"

# ------------------------------------------------------- 1. последний тег апстрима
if (-not (Test-Path (Join-Path $Repo ".git"))) { Fail 11 ("не найден git-репозиторий: " + $Repo) }

$gitOk = (Invoke-Git @("rev-parse", "--is-inside-work-tree") -AllowFail -Quiet).Code
if ($gitOk -ne 0) { Fail 11 "репозиторий не является git worktree" }

$remoteTags = (Invoke-Git @("ls-remote", "--tags", "--refs", $UpstreamUrl, "v*") -AllowFail).Output
if (-not $remoteTags) { Fail 11 ("не получены теги апстрима с " + $UpstreamUrl) }
$candidates = @()
foreach ($line in ($remoteTags -split "\r?\n")) {
  if (-not $line) { continue }
  $parts = $line -split "\s+"
  if ($parts.Count -lt 2) { continue }
  $refName = $parts[1]
  if ($refName -notmatch "^refs/tags/v[0-9]+\.[0-9]+\.[0-9]+$") { continue }
  $ver = ($refName -replace "^refs/tags/v", "")
  $candidates += [pscustomobject]@{ Tag = ($refName -replace "^refs/tags/", ""); Sha = $parts[0]; Version = [version]$ver; Raw = $ver }
}
if ($candidates.Count -eq 0) { Fail 11 "в апстриме не найдено релизных тегов вида vX.Y.Z" }
$latest = ($candidates | Sort-Object -Property Version -Descending | Select-Object -First 1)
Write-Log ("последний тег апстрима: " + $latest.Tag + " (" + $latest.Sha.Substring(0,12) + ")")
if ($Tag) {
  $explicit = $candidates | Where-Object { $_.Tag -eq $Tag } | Select-Object -First 1
  if (-not $explicit) { Fail 11 ("тег " + $Tag + " не найден в апстриме") }
  $target = $explicit
} else {
  $target = $latest
}
$upVersion = $target.Raw

# ---------------------------------------------------------- 2. идемпотентность
$already = @($state.history | Where-Object { $_.upstreamTag -eq $target.Tag -and $_.releaseTag })
if ($already.Count -gt 0 -and -not $Force) {
  $rel = $already[$already.Count - 1].releaseTag
  $tagExists = (Invoke-Git @("rev-parse", "-q", "--verify", ("refs/tags/" + $rel)) -AllowFail -Quiet).Code -eq 0
  if ($tagExists) {
    Write-Log ("для " + $target.Tag + " уже есть наша сборка " + $rel + " - синхронизация не нужна, выходим без ошибки (код 0)")
    exit 0
  }
}

# --- сухой прогон ------------------------------------------------------------
# DryRun обязан быть строго read-only, поэтому выходим ДО любых побочных эффектов:
# раньше проверка стояла после git config, git switch и создания каталога сборки,
# и "сухой прогон" менял репозиторий снаружи (этим пользовался шаг sync-dryrun
# в run-all-checks.ps1, который заявлен read-only).
if ($DryRun) {
  $planBranch = "sync/" + $target.Tag
  $planStage  = Join-Path (Join-Path $WorkRoot "build") $target.Tag
  Write-Log ("DRY-RUN: были бы fetch " + $target.Tag + ", merge в " + $planBranch + ", сборка в " + $planStage + ", тег, публикация релиза. Изменений не вносил.")
  Write-Step "DRY-RUN завершён, ничего не изменено"
  exit 0
}

# --- git-идентичность -------------------------------------------------------
# Копия репозитория (например в work\drill) не наследует repo-локальные user.name/
# user.email, а без них merge и commit падают с "unable to auto-detect email address".
# Проверяем до любых изменений: если пусто - берём автора последнего коммита и пишем
# идентичность локально для этого репозитория.
$gName = (Invoke-Git @("config", "--get", "user.name") -AllowFail -Quiet).Output.Trim()
$gMail = (Invoke-Git @("config", "--get", "user.email") -AllowFail -Quiet).Output.Trim()
if (-not $gName -or -not $gMail) {
  $authorRaw = (Invoke-Git @("log", "-1", "--format=%an%n%ae") -AllowFail -Quiet).Output
  $authorParts = @((($authorRaw -split "\r?\n") | Where-Object { $_.Trim() }))
  $fbName = if ($authorParts.Count -ge 1) { $authorParts[0].Trim() } else { "Portmaster RUS" }
  $fbMail = if ($authorParts.Count -ge 2) { $authorParts[1].Trim() } else { "portmaster-rus@localhost" }
  if (-not $gName) { [void](Invoke-Git @("config", "user.name", $fbName)); Write-Log ("git user.name не задан, выставил локально: " + $fbName) }
  if (-not $gMail) { [void](Invoke-Git @("config", "user.email", $fbMail)); Write-Log ("git user.email не задан, выставил локально: " + $fbMail) }
} else {
  Write-Log ("git идентичность: " + $gName + " <" + $gMail + ">")
}

$dirty = (Invoke-Git @("status", "--porcelain") -Quiet).Output
if ($dirty -and -not $Force) {
  Fail 2 ("рабочее дерево не пустое, сначала закоммитьте или уберите изменения")
}

$curBranch = (Invoke-Git @("rev-parse", "--abbrev-ref", "HEAD") -Quiet).Output.Trim()
if ($curBranch -ne $Branch) {
  Write-Log ("переключаюсь с " + $curBranch + " на " + $Branch)
  [void](Invoke-Git @("switch", $Branch))
}

# ---------------------------------------------------------------- 3. инструменты
$NodeExe = Resolve-Exe $NodeExe "node" @("C:\Program Files\nodejs\node.exe")
$GoExe   = Resolve-Exe $GoExe   "go"   @("C:\Program Files\Go\bin\go.exe")
if (-not $NodeExe) { Fail 13 "не найден node.exe" }
if (-not $GoExe -and -not $NoBuild) { Fail 13 "не найден go.exe" }
Write-Log ("node=" + $NodeExe)
Write-Log ("go=" + $GoExe)

# ssh-agent может быть пуст после перезагрузки (ключ добавляет VS Code).
$sshList = ""
try { $sshList = (& ssh-add -l 2>&1 | Out-String) } catch { $sshList = "" }
if ($sshList -notmatch "ED25519|RSA") {
  $key = Join-Path $env:USERPROFILE ".ssh\id_ed25519"
  if (Test-Path $key) {
    $env:GIT_SSH_COMMAND = "ssh -i " + [char]34 + $key + [char]34 + " -o IdentitiesOnly=yes"
    Write-Log "ssh-agent пуст, использую ключ id_ed25519 напрямую"
  } else {
    Write-Log "ВНИМАНИЕ: ssh-agent пуст и нет id_ed25519, push может не сработать"
  }
}

$syncBranch = "sync/" + $target.Tag
$stage      = Join-Path (Join-Path $WorkRoot "build") $target.Tag
New-Item -ItemType Directory -Force -Path $stage | Out-Null
Write-Step ("ветка синхронизации: " + $syncBranch + ", каталог: " + $stage)

# ------------------------------------------------------------ 4. fetch и merge
$localSha = (Invoke-Git @("rev-parse", "-q", "--verify", ("refs/tags/" + $target.Tag + "^{commit}")) -AllowFail -Quiet).Output.Trim()
if ($localSha -ne $target.Sha) {
  Write-Log ("тег " + $target.Tag + " отсутствует или устарел локально, делаю fetch")
  [void](Invoke-Git @("fetch", "--no-tags", $UpstreamUrl, ("+refs/tags/" + $target.Tag + ":refs/tags/" + $target.Tag)))
}

[void](Invoke-Git @("branch", "-D", $syncBranch) -AllowFail -Quiet)
[void](Invoke-Git @("switch", "-c", $syncBranch))

# Запоминаем вершину нашей ветки: по ней потом видно, какие .go файлы принесло имя merge,
# а не "все .go, отличающиеся от тега апстрима" (это разные вещи).
$preMergeSha = (Invoke-Git @("rev-parse", "HEAD") -Quiet).Output.Trim()

Write-Step ("merge " + $target.Tag)
$merge = Invoke-Git @("merge", "--no-ff", "--no-edit", ("refs/tags/" + $target.Tag)) -AllowFail
if ($merge.Code -ne 0) {
  $conflicts = (Invoke-Git @("diff", "--name-only", "--diff-filter=U") -AllowFail -Quiet).Output
  $list = @(($conflicts -split "\r?\n") | Where-Object { $_ })
  # Слияние падает не только из-за конфликтов: нет git-идентичности, занят index.lock,
  # нет прав на файл. Тогда список неразрешённых путей пуст, и прежняя ветка кода
  # докладывала "конфликт слияния в 0 файлах", теряя настоящую причину. Теперь она
  # попадает в лог, а код возврата 11 прямо говорит "сбой git, а не конфликт".
  if ($list.Count -eq 0) {
    $mergeTail = @(($merge.Output -split "\r?\n") | Where-Object { $_ -and ($_ -notmatch "^System\.Management\.Automation\.RemoteException$") })
    $hasMergeHead = (Invoke-Git @("rev-parse", "-q", "--verify", "MERGE_HEAD") -AllowFail -Quiet).Code -eq 0
    if ($hasMergeHead) { [void](Invoke-Git @("merge", "--abort") -AllowFail -Quiet) }
    [void](Invoke-Git @("switch", $Branch) -AllowFail -Quiet)
    [void](Invoke-Git @("branch", "-D", $syncBranch) -AllowFail -Quiet)
    Fail 11 ("merge " + $target.Tag + " не выполнен и конфликтных файлов нет; последнее от git: " + (($mergeTail | Select-Object -Last 8) -join " | "))
  }
  $report = Join-Path $LogDir ("conflict-" + $target.Tag + "-" + $stamp + ".md")
  $body = @()
  $body += "# Конфликт слияния " + $target.Tag
  $body += ""
  $body += "Дата: " + (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
  $body += "Ветка: " + $Branch + ", база слияния: " + $target.Tag + " (" + $target.Sha + ")"
  $body += "Лог: " + $script:Log
  $body += ""
  $body += "## Конфликтные файлы (" + $list.Count + ")"
  $body += ""
  foreach ($f in $list) { $body += "* " + $f }
  $body += ""
  $body += "## Как разрешать"
  $body += ""
  $body += "1. git switch " + $syncBranch + " (merge уже откачен, ветки нет - создайте заново от " + $Branch + ")"
  $body += "2. git merge --no-ff " + $target.Tag
  $body += "3. Правила для наших файлов: в словарях assets/data/i18n/*.json и base/i18n/translations/*.json"
  $body += "   состав ключей берём из апстрима, наши значения добавляем скриптом merge-i18n-frags.mjs, не руками;"
  $body += "   в шаблонах .html сохраняем структуру апстрима и переносим наши пайпы translate;"
  $body += "   в app.module.ts и locale.service.ts объединяем импорты, а не выбираем сторону."
  $body += "4. node scripts\merge-i18n-frags.mjs <каталог фрагментов>, затем node scripts\verify-i18n-gate.mjs"
  $body += "5. После разрешения и коммита: scripts\sync-upstream.ps1 -Force (сборка и релиз пойдут заново)"
  $body += ""
  $body += "## Автоматический откат уже выполнен"
  $body += ""
  $body += "git merge --abort выполнен, рабочее дерево на ветке " + $Branch + " чистое."
  Set-Content -LiteralPath $report -Value ($body -join $NL) -Encoding UTF8
  [void](Invoke-Git @("merge", "--abort") -AllowFail -Quiet)
  [void](Invoke-Git @("switch", $Branch) -AllowFail -Quiet)
  [void](Invoke-Git @("branch", "-D", $syncBranch) -AllowFail -Quiet)
  Write-Log ("конфликт слияния, отчёт: " + $report)
  Fail 10 ("конфликт слияния в " + $list.Count + " файлах: " + (($list | Select-Object -First 5) -join ", ") + " (отчёт: " + $report + ")")
}
if ($merge.Output -match "Already up to date") {
  Write-Log "апстрим уже влит, изменений нет, выходим без ошибки (код 0)"
  [void](Invoke-Git @("switch", $Branch) -AllowFail -Quiet)
  [void](Invoke-Git @("branch", "-D", $syncBranch) -AllowFail -Quiet)
  exit 0
}

# ------------------------------------- 5. новые ключи словарей (обнаружение + мерж)
$fragRoot = Join-Path $stage "i18n-frags"
New-Item -ItemType Directory -Force -Path $fragRoot | Out-Null
$prevTag = "" + $state.lastUpstreamTag
$discover = Join-Path $Repo "scripts\i18n-discover.mjs"
if (Test-Path $discover) {
  if (-not $prevTag) {
    Write-Log "в состоянии нет предыдущего тега апстрима: обнаружение новых строк пропущено"
  } else {
    Write-Step ("обнаружение новых строк апстрима: " + $prevTag + " -> " + $target.Tag)
    [void](Invoke-Tool $NodeExe @($discover, "--repo", $Repo, "--base", $prevTag, "--head", $target.Tag, "--out", $fragRoot) "i18n-discover" 12)
  }
} else {
  Write-Log ("ВНИМАНИЕ: нет " + $discover + " - новые строки апстрима не обнаруживаются")
}

if ($FragmentDir) {
  if (-not (Test-Path $FragmentDir)) { Fail 12 ("нет каталога ручных фрагментов: " + $FragmentDir) }
  $manual = Get-ChildItem -LiteralPath $FragmentDir -Filter "i18n-frag-*.json" -File -ErrorAction SilentlyContinue
  foreach ($m in $manual) { Copy-Item -LiteralPath $m.FullName -Destination $fragRoot -Force }
  Write-Log ("ручных фрагментов добавлено: " + @($manual).Count + " из " + $FragmentDir)
}

$fragCount = @(Get-ChildItem -LiteralPath $fragRoot -Filter "i18n-frag-*.json" -File -ErrorAction SilentlyContinue).Count
$mergeScript = Join-Path $Repo "scripts\merge-i18n-frags.mjs"
if ($fragCount -gt 0) {
  Write-Step ("слияние фрагментов в словари: " + $fragCount + " файл(ов)")
  # merge-i18n-frags.mjs: английский текст существующих ключей не перетирается,
  # а ru для новых ключей берётся из фрагмента (для авто-фрагментов это en-заглушка).
  [void](Invoke-Tool $NodeExe @($mergeScript, $fragRoot) "merge-i18n-frags" 12)
} else {
  Write-Log "фрагментов нет: словари не меняются"
}

$gate = Join-Path $Repo "scripts\verify-i18n-gate.mjs"
if (Test-Path $gate) {
  Write-Step "проверка словарей (verify-i18n-gate)"
  [void](Invoke-Tool $NodeExe @($gate, "--repo", $Repo, "--max-identical", ("" + $MaxIdentical)) "verify-i18n-gate" 12)

# 5b. Подсказки интерфейса (helptexts). en/ru - из YAML-источников, остальные языки -
#     готовыми файлами assets\data\helptexts\<lang>.json. Генератор дозаполняет
#     пропущенные ключи английским текстом, поэтому новая тема апстрима не ломает
#     сборку; --allow-missing делает такие пропуски предупреждением, а не провалом
#     проверки - иначе недельная синхронизация встала бы на каждом новом ключе.
$helptextsSteps = @("helptexts-to-json.mjs", "build-helptexts-ts.mjs")
foreach ($htName in $helptextsSteps) {
  $htPath = Join-Path $Repo ("scripts\" + $htName)
  if (Test-Path $htPath) { [void](Invoke-Tool $NodeExe @($htPath, "--repo", $Repo) $htName 12) }
}
$helptextsVerify = Join-Path $Repo "scripts\verify-helptexts.mjs"
if (Test-Path $helptextsVerify) {
  Write-Step "проверка подсказок (verify-helptexts)"
  [void](Invoke-Tool $NodeExe @($helptextsVerify, "--repo", $Repo, "--max-identical", ("30"), "--allow-missing") "verify-helptexts" 12)
}

# 5c. Переводы настроек ядра (base\i18n\translations\<lang>.json). Файлы встраиваются в
#     бинарник через go:embed, поэтому проверяется только контракт: набор ключей как в
#     en.json, непустые name/description/category, письменность. --allow-missing оставляет
#     отсутствующий язык предупреждением: новый язык апстрима не должен валить синхронизацию,
#     а испорченный (пустые строки, разъехавшиеся ключи) - должен.
$coreI18nVerify = Join-Path $Repo "scripts\verify-core-i18n.mjs"
if (Test-Path $coreI18nVerify) {
  Write-Step "проверка переводов настроек ядра (verify-core-i18n)"
  [void](Invoke-Tool $NodeExe @($coreI18nVerify, "--repo", $Repo, "--allow-missing") "verify-core-i18n" 12)
}
} else {
  Write-Log ("ВНИМАНИЕ: нет " + $gate + " - словари не проверены")
}

# ------------------------------------------------------------- 6. тесты и сборка
if (-not $SkipTests) {
  # ВАЖНО (найдено дрелью 01.12): ./service/firewall/... содержит Linux-only eBPF код
  # (link.AttachTracing, unix.ByteSliceToString), который под Windows не собирается.
  # Прежняя команда "go test ./service/firewall/..." на этой машине падала ВСЕГДА,
  # то есть недельная синхронизация не могла пройти проверку даже при корректном
  # слиянии. Проверяем только то, что собирается под текущую ОС: каждый пакет
  # отдельно через go build, собираемые - в go test.
  Write-Step "go test (base/i18n + пакеты service/firewall, собираемые на этой ОС)"
  $__prevEap = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  $fwAll = @()
  try { $fwAll = @((& $GoExe list ./service/firewall/... 2>$null) | Where-Object { $_ }) } catch { $fwAll = @() }
  $fwTestable = @()
  $fwSkipped = @()
  foreach ($pkg in $fwAll) {
    $null = (& $GoExe build $pkg 2>&1)
    if ($LASTEXITCODE -eq 0) { $fwTestable += $pkg } else { $fwSkipped += $pkg }
  }
  $ErrorActionPreference = $__prevEap
  if ($fwSkipped.Count -gt 0) {
    Write-Log ("  пропущено (не собирается на этой ОС): " + (($fwSkipped | ForEach-Object { ($_ -split "/")[-1] }) -join ", "))
  }
  $testArgs = @("test", "-count=1", "./base/i18n/...") + $fwTestable
  [void](Invoke-Tool $GoExe $testArgs "go test" 13)

  Write-Step "gofmt по файлам, которые принесло слияние"
  # Раньше здесь было "go fmt -l": у go fmt нет ключа -l (он есть у gofmt), поэтому
  # шаг падал с "flag provided but not defined: -l" на первом же изменённом .go файле.
  # Сравнение шло с тегом апстрима, то есть включало ВСЕ наши .go правки - берём diff
  # относительно вершины ветки до слияния.
  $gofmtExe = Join-Path (Split-Path $GoExe -Parent) "gofmt.exe"
  if (-not (Test-Path -LiteralPath $gofmtExe)) { $gofmtExe = Resolve-Exe "" "gofmt" @() }
  $changedGo = (Invoke-Git @("diff", "--name-only", $preMergeSha, "HEAD", "--", "*.go") -AllowFail -Quiet).Output
  $changedGoList = @(($changedGo -split "\r?\n") | Where-Object { $_ })
  Write-Log ("  .go файлов после слияния: " + $changedGoList.Count)
  if (-not $gofmtExe) {
    Write-Log "  ВНИМАНИЕ: gofmt.exe не найден, проверка формата пропущена"
  } elseif ($changedGoList.Count -gt 0) {
    $bad = @()
    $__prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
      foreach ($f in $changedGoList) {
        $full = Join-Path $Repo ($f -replace "/", "\")
        if (-not (Test-Path $full)) { continue }
        $fmt = (& $gofmtExe -l $full 2>&1 | Out-String)
        if ($LASTEXITCODE -ne 0) { $bad += ($f + " (gofmt не смог проверить)") }
        elseif ($fmt.Trim()) { $bad += $f }
      }
    } finally { $ErrorActionPreference = $__prevEap }
    if ($bad.Count -gt 0) { Fail 13 ("не отформатированы gofmt: " + ($bad -join ", ")) }
    Write-Log "  gofmt: чисто"
  } else {
    Write-Log "  изменённых .go файлов нет, проверять нечего"
  }
}

$rev = 1
$existing = (Invoke-Git @("tag", "-l", ("v" + $upVersion + "-r*")) -AllowFail -Quiet).Output
foreach ($t in (($existing -split "\r?\n") | Where-Object { $_ })) {
  if ($t -match ("^v" + [regex]::Escape($upVersion) + "-r([0-9]+)$")) {
    $n = [int]$Matches[1]
    if ($n -ge $rev) { $rev = $n + 1 }
  }
}
$ourVersion = $upVersion + "-r" + $rev
$ourTag     = "v" + $ourVersion
Write-Step ("наша версия сборки: " + $ourVersion + " (тег " + $ourTag + ")")

$artifacts = Join-Path $stage "artifacts"
New-Item -ItemType Directory -Force -Path $artifacts | Out-Null

if (-not $NoBuild) {
  $buildScript = Join-Path $Repo "scripts\build-all.ps1"
  if (-not (Test-Path $buildScript)) { Fail 13 ("нет " + $buildScript) }
  Write-Step "сборка UI и ядра (scripts\build-all.ps1)"
  $ps51 = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
  # -Version передаём явно: build-all.ps1 берёт версию из последнего тега репозитория,
  # а нам нужна версия АПСТРИМНОГО тега, с которым сливаемся (при переходе на 2.3.0
  # последний наш тег ещё 2.2.9-rN, и имена артефактов разъехались бы).
  [void](Invoke-Tool $ps51 @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $buildScript, "-OutDir", $artifacts, "-Version", $upVersion, "-Revision", ("" + $rev)) "build-all.ps1" 13)

  # Переименовываем артефакты в нашу версию с ревизией (portmaster-ui-2.2.9-r13.zip и
  # portmaster-core-2.2.9-r13.exe): build-all.ps1 кладёт их под базовой версией.
  $uiSrc   = Join-Path $artifacts ("portmaster-ru-" + $upVersion + ".zip")
  $coreSrc = Join-Path $artifacts ("portmaster-core-" + $upVersion + "-ru.exe")
  $uiDst   = Join-Path $artifacts ("portmaster-ui-" + $ourVersion + ".zip")
  $coreDst = Join-Path $artifacts ("portmaster-core-" + $ourVersion + ".exe")
  if (Test-Path $uiSrc)   { Move-Item -LiteralPath $uiSrc -Destination $uiDst -Force }     else { Fail 13 ("не найден артефакт UI: " + $uiSrc) }
  if (Test-Path $coreSrc) { Move-Item -LiteralPath $coreSrc -Destination $coreDst -Force } else { Fail 13 ("не найден артефакт ядра: " + $coreSrc) }
  foreach ($f in @($uiDst, $coreDst)) {
    $h = Get-Sha256Hex $f
    Write-Log ("  артефакт " + (Split-Path $f -Leaf) + " " + (Get-Item $f).Length + " б, sha256 " + $h)
  }
} else {
  Write-Log "сборка пропущена (-NoBuild)"
}

# ------------------------------------------------------- 7. коммит, тег, push
$changeList = (Invoke-Git @("status", "--porcelain") -Quiet).Output
if ($changeList) {
  Write-Step "коммит изменений после слияния и словарей"
  [void](Invoke-Git @("add", "-A"))
  $msg = "Синхронизация с апстримом " + $target.Tag + " (сборка " + $ourVersion + ")"
  [void](Invoke-Git @("commit", "-m", $msg))
} else {
  Write-Log "изменений для коммита нет"
}

[void](Invoke-Git @("tag", "-a", $ourTag, "-m", ("Сборка RUS " + $ourVersion + " на базе апстрима " + $target.Tag)))

# основную ветку переводим на sync-ветку (быстрое вперёд)
[void](Invoke-Git @("switch", $Branch))
[void](Invoke-Git @("merge", "--ff-only", $syncBranch))

if (-not $NoPush) {
  Write-Step "push в origin"
  [void](Invoke-Git @("push", "origin", $Branch))
  [void](Invoke-Git @("push", "origin", $ourTag))
} else {
  Write-Log "push пропущен (-NoPush)"
}

# ------------------------------------------------------------ 8. публикация релиза
$releaseUrl = ""
if (-not $NoRelease) {
  $publish = Join-Path $PSScriptRoot "publish-release.ps1"
  if (-not (Test-Path $publish)) { Fail 15 ("нет " + $publish) }
  Write-Step ("публикация GitHub Release " + $ourTag)
  $pubArgs = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $publish,
               # -Version это версия приложения (2.2.9): из неё публикатор делает
               # manifest-2.2.9.json и поле Version манифеста. Наша версия с ревизией
               # (2.2.9-r11) давала manifest-2.2.9-r11.json, и verify-release.mjs
               # валил релиз (exit 15), а запись состояния не выполнялась.
               "-Repo", $Repo, "-Tag", $ourTag, "-Version", $upVersion,
               "-UpstreamTag", $target.Tag, "-UpstreamVersion", $upVersion,
               "-Revision", ("" + $rev), "-ArtifactsDir", $artifacts,
               "-LogFile", $script:Log)
  if ($TokenFile) { $pubArgs += @("-TokenFile", $TokenFile) }
  $ps51b = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
  $relOut = Invoke-Tool $ps51b $pubArgs "publish-release.ps1" 15
  if ($relOut -match "(https://[^\s]+)") { $releaseUrl = $Matches[1] }
} else {
  Write-Log "публикация пропущена (-NoRelease)"
}

# ---------------------------------------------------------------- 9. состояние
$entry = New-Object psobject
Add-Member -InputObject $entry -MemberType NoteProperty -Name upstreamTag     -Value $target.Tag
Add-Member -InputObject $entry -MemberType NoteProperty -Name upstreamSha     -Value $target.Sha
Add-Member -InputObject $entry -MemberType NoteProperty -Name upstreamVersion -Value $upVersion
Add-Member -InputObject $entry -MemberType NoteProperty -Name releaseTag      -Value $ourTag
Add-Member -InputObject $entry -MemberType NoteProperty -Name releaseUrl      -Value $releaseUrl
Add-Member -InputObject $entry -MemberType NoteProperty -Name builtAt         -Value (Get-Date -Format "yyyy-MM-ddTHH:mm:ssK")
Add-Member -InputObject $entry -MemberType NoteProperty -Name artifactsDir    -Value $artifacts
Add-Member -InputObject $entry -MemberType NoteProperty -Name log             -Value $script:Log
$hist = @($state.history)
$hist += $entry
$state.lastUpstreamTag = $target.Tag
$state.history = $hist
($state | ConvertTo-Json -Depth 6) | Set-Content -LiteralPath $StateFile -Encoding UTF8

Write-Step "готово"
Write-Log ("наша сборка: " + $ourTag + ", релиз: " + $releaseUrl)
Write-Log ("артефакты: " + $artifacts)
Send-Notice "Portmaster RUS: собрана версия " ($ourVersion + ", апстрим " + $target.Tag + ". Артефакты: " + $artifacts)
exit 0

} catch {
  # Раньше здесь был только finally: необработанное исключение молча убивало скрипт
  # (в Планировщике окно скрыто, stderr никто не читает) - в логе оставалась одна
  # строка "старт", а задача возвращала код 1 без объяснения. Теперь причина в логе.
  $errMsg = $_.Exception.Message
  $errLine = $_.InvocationInfo.ScriptLineNumber
  try {
    Write-Log ("СБОЙ на строке " + $errLine + ": " + $errMsg)
    if ($_.ScriptStackTrace) { Write-Log ($_.ScriptStackTrace) }
  } catch {}
  Write-Host ("СБОЙ: " + $errMsg)
  exit 1
} finally {
  Remove-Item -LiteralPath $LockFile -Force -ErrorAction SilentlyContinue
}
