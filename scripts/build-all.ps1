<#
  build-all.ps1 — пересборка UI (portmaster.zip) и ядра (portmaster-core.exe) из этого репозитория.

  Запуск из корня репозитория или из scripts\:
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-all.ps1
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-all.ps1 -SkipLibs   # UI без пересборки библиотек
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-all.ps1 -SkipUi     # только ядро

  Артефакты кладутся в ..\work (рядом с репозиторием):
    work\portmaster-ru-<версия>.zip        — UI для C:\Program Files\Portmaster\portmaster.zip
    work\portmaster-core-<версия>-ru.exe   — ядро для C:\Program Files\Portmaster\portmaster-core.exe
  Лог: work\build-<дата>.log

  ПАРАМЕТРЫ, ОТ КОТОРЫХ ЗАВИСИТ ВЕРСИЯ СБОРКИ:
    -Version <X.Y.Z>  базовая версия апстрима: идёт в имена артефактов и в ldflags
                      (info.version). По умолчанию определяется по последнему тегу
                      репозитория (v2.2.9-r13 -> 2.2.9), иначе 2.2.9.
    -Revision <N>     номер нашей ревизии (N из тега v<X.Y.Z>-rN). Идёт в ядро через
                      ldflags (info.revision) и даёт строку версии "2.2.9-rN".
                      ПО УМОЛЧАНИЮ 0 - ядро сообщит просто "2.2.9", ревизия теряется,
                      и канал обновлений считает такую сборку тем же релизом, что и
                      предыдущий: после установки он будет предлагать её же снова.
                      Для релиза -Revision задавайте ВСЕГДА.
#>
param(
  [switch]$SkipLibs,
  [switch]$SkipUi,
  [switch]$SkipCore,
  [string]$OutDir = "",
  # Русская ревизия сборки: N из тега v<версия>-rN (8 для v2.2.9-r8). Попадает в ядро
  # через ldflags: без неё канал обновлений считает свежую сборку «2.2.9» и предлагает
  # установить её же. 0 = ядро без ревизии (для релиза так делать нельзя, см. шапку).
  [int]$Revision = 0,
  # Базовая версия апстрима для имён артефактов и ldflags; пусто = определить по тегу.
  [string]$Version = ""
)
$ErrorActionPreference = "Stop"
# Окружение: дочерние процессы могут получить пустой env (например при запуске из агента),
# поэтому выставляем обязательные для go и git переменные явно.
if (-not $env:USERPROFILE) { $env:USERPROFILE = "C:\Users\" + [Environment]::UserName }
if (-not $env:HOME) { $env:HOME = $env:USERPROFILE }
if (-not $env:LOCALAPPDATA) { $env:LOCALAPPDATA = Join-Path $env:USERPROFILE "AppData\Local" }
if (-not $env:GOPATH) { $env:GOPATH = Join-Path $env:USERPROFILE "go" }
if (-not $env:GOMODCACHE) { $env:GOMODCACHE = Join-Path $env:GOPATH "pkg\mod" }
if (-not $env:GOCACHE) { $env:GOCACHE = Join-Path $env:LOCALAPPDATA "go-build" }
# Без PATHEXT cmd.exe/npm не находят .cmd-обёртки (cross-env, ng) — при пустом окружении задаём явно.
if (-not $env:PATHEXT -or $env:PATHEXT -notmatch '(?i)(^|;)\.EXE(;|$)') { $env:PATHEXT = ".COM;.EXE;.BAT;.CMD;.VBS;.VBE;.JS;.JSE;.WSF;.WSH;.MSC" }
if (-not $env:ComSpec) { $env:ComSpec = "C:\Windows\System32\cmd.exe" }
if (-not $env:TEMP) { $env:TEMP = Join-Path $env:LOCALAPPDATA "Temp" }
if (-not $env:PATH) { $env:PATH = "C:\Windows\system32;C:\Windows" }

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
$repo = Split-Path $PSScriptRoot -Parent
if (-not (Test-Path (Join-Path $repo "desktop\angular\package.json"))) { $repo = (Get-Location).Path }
if (-not $OutDir) { $OutDir = Join-Path (Split-Path $repo -Parent) "work" }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
# Базовая версия: раньше "2.2.9" была зашита в имена артефактов и в ldflags. Берём её
# из последнего тега репозитория (v2.2.9-r13 -> 2.2.9), а если тегов нет - 2.2.9.
if (-not $Version) {
  $Version = "2.2.9"
  $__git = @(Get-Command git -CommandType Application -ErrorAction SilentlyContinue)
  if ($__git.Count -gt 0) {
    try {
      $__tag = (& ([string]$__git[0].Source) -C $repo describe --tags --abbrev=0 2>$null)
      if ($__tag -and $__tag -match '^v?(\d+\.\d+\.\d+)') { $Version = $Matches[1] }
    } catch { }
  }
}
# Get-Command может вернуть массив (несколько node.exe в PATH) - берём первый.
$__n = @(Get-Command node -ErrorAction SilentlyContinue)
$node = ""
if ($__n.Count -gt 0) { $node = [string]$__n[0].Source }
if (-not $node) { $node = "C:\Program Files\nodejs\node.exe" }
# Выбор Go: go.mod требует toolchain go1.26.3, а установленный в системе может быть старее.
# Тогда go пробует переключиться на скачанный toolchain и на Windows это иногда падает
# с "executable file not found in %PATH%". Поэтому сначала ищем toolchain в кеше модулей.
$go = ""
if ($env:GOMODCACHE) {
  $wanted = ""
$goModPath = Join-Path $repo "go.mod"
if (Test-Path $goModPath) {
  $m = Select-String -Path $goModPath -Pattern "^toolchain\s+(go[0-9.]+)" -ErrorAction Ignore | Select-Object -First 1
  if ($m) { $wanted = $m.Matches[0].Groups[1].Value }
}
$cached = Get-ChildItem (Join-Path $env:GOMODCACHE "golang.org") -Directory -Filter "toolchain@*" -ErrorAction Ignore |
    Where-Object { Test-Path (Join-Path $_.FullName "bin\go.exe") } |
    ForEach-Object { [pscustomobject]@{ Dir = $_; Name = $_.Name; Wanted = ($wanted -and $_.Name -like "*$wanted*") } } |
    Sort-Object @{ Expression = "Wanted"; Descending = $true }, @{ Expression = "Name"; Descending = $true } |
    Select-Object -First 1 | ForEach-Object { $_.Dir }
  if ($cached) { $go = Join-Path $cached.FullName "bin\go.exe" }
}
if (-not $go) {
  $cmd = @(Get-Command go -ErrorAction Ignore)
  if ($cmd.Count -gt 0) { $go = [string]$cmd[0].Source } else { $go = "C:\Program Files\Go\bin\go.exe" }
}
$log   = Join-Path $OutDir ("build-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".log")
function Log($m) { $l = "[{0}] {1}" -f (Get-Date -Format HH:mm:ss), $m; Write-Host $l; Add-Content -Path $log -Value $l -Encoding utf8 }
function Run($exe, $argv, $cwd) {
  Log ("run: " + (Split-Path $exe -Leaf) + " " + ($argv -join " ") + "  (cwd=" + $cwd + ")")
  # Запускаем через Start-Process: оператор вызова & в этом окружении молча ничего не
  # выполняет (ни вывода, ни $LASTEXITCODE). Start-Process склеивает массив аргументов
  # без кавычек, поэтому пути с пробелами ("C:\Program Files\...") квотируем сами.
  $quoted = ($argv | ForEach-Object {
    $arg = "$_"
    if ($arg -match "\s" -or $arg -eq "") { [char]34 + $arg + [char]34 } else { $arg }
  }) -join " "
  # Вывод дочерних процессов - во временный каталог, НЕ в $OutDir: публикатор берёт
  # из каталога артефактов все файлы, и build-stdout.txt / build-stderr.txt уезжали
  # в релиз третьим-четвёртым ассетом (verify-release.mjs валит релиз при >2 ассетах).
  $tmpBase = Join-Path ([System.IO.Path]::GetTempPath()) ("pmrus-build-" + [guid]::NewGuid().ToString("N"))
  $so = $tmpBase + "-stdout.txt"
  $se = $tmpBase + "-stderr.txt"
  $p = Start-Process -FilePath $exe -ArgumentList $quoted -WorkingDirectory $cwd -NoNewWindow -PassThru -Wait -RedirectStandardOutput $so -RedirectStandardError $se
  $out = Get-Content $so -Raw -ErrorAction Ignore
  $err = Get-Content $se -Raw -ErrorAction Ignore
  foreach ($tmpFile in @($so, $se)) { Remove-Item $tmpFile -Force -ErrorAction Ignore }
  if ($out) { Add-Content -Path $log -Value $out.TrimEnd() -Encoding utf8 }
  if ($err) { Add-Content -Path $log -Value ("STDERR: " + $err.TrimEnd()) -Encoding utf8 }
  Log ("exit=" + $p.ExitCode)
  if ($p.ExitCode -ne 0) {
    $all = ("$out" + [Environment]::NewLine + "$err").Trim()
    if ($all.Length -gt 800) { $all = $all.Substring($all.Length - 800) }
    throw ("failed: " + (Split-Path $exe -Leaf) + " exit=" + $p.ExitCode + [Environment]::NewLine + $all)
  }
}

Log ("repo=" + $repo)
Log ("out=" + $OutDir)
Log ("go=" + $go)
Log ("version=" + $Version + ", revision=" + $Revision)
if ($Revision -le 0) {
  Log ("  ВНИМАНИЕ: -Revision не задан (0): ядро соберётся как " + $Version + " без ревизии.")
  Log ("  Канал обновлений сочтёт такую сборку тем же релизом и будет предлагать её же;")
  Log ("  для релиза передавайте -Revision N из тега v" + $Version + "-rN.")
}

# 0. словари: канонический каталог -> desktop/angular/src/assets/i18n (каталог в .gitignore)
#    Реестр языков (languages.json) генерируется по наличию словарей: положили
#    assets/data/i18n/de.json — немецкий сразу появился в селекторе языка.
$canon = Join-Path $repo "assets\data\i18n"
$dst   = Join-Path $repo "desktop\angular\src\assets\i18n"

if (-not $node -or -not (Test-Path $node)) { throw "node.exe не найден: без него не сгенерировать реестр языков" }

# Start-Process, а не "&": в части оболочек $LASTEXITCODE после "&" остаётся пустым
# и ошибка генерации проходит незамеченной.
$genLog = Join-Path $env:TEMP ("gen-lang-" + [guid]::NewGuid().ToString("N") + ".log")
$genErr = $genLog + ".err"
$genArgs = @((Join-Path $repo "scripts\gen-language-index.mjs"), "--quiet")
$gen = Start-Process -FilePath $node -ArgumentList $genArgs -Wait -PassThru -NoNewWindow -RedirectStandardOutput $genLog -RedirectStandardError $genErr
foreach ($f in @($genLog, $genErr)) {
  if (Test-Path $f) { Get-Content $f | ForEach-Object { if ($_.Trim()) { Log ("  node: " + $_) } }; Remove-Item $f -Force }
}
if ($gen.ExitCode -ne 0) { throw ("генерация реестра языков не удалась (exit " + $gen.ExitCode + ")") }

New-Item -ItemType Directory -Force -Path $dst | Out-Null
$dicts = @(Get-ChildItem -Path $canon -Filter *.json -File)
foreach ($d in $dicts) { Copy-Item $d.FullName $dst -Force }

$langs = (Get-Content (Join-Path $dst "languages.json") -Raw | ConvertFrom-Json).languages
$langList = ($langs | ForEach-Object { $_.code + " " + $_.coverage + "%" }) -join ", "
Log ("i18n synced: " + $dicts.Count + " файлов; языки: " + $langList)

# 0b. подсказки интерфейса (helptexts): канонические JSON -> сгенерированный TS-модуль.
#     en/ru приходят из YAML-источников (scripts\helptexts-to-json.mjs), остальные языки -
#     файлами assets\data\helptexts\<lang>.json. Без этого шага UI собирается со старым
#     набором языков подсказок.
$psHelptexts = Join-Path $repo "scripts\helptexts-to-json.mjs"
$psHelptextsTs = Join-Path $repo "scripts\build-helptexts-ts.mjs"
$psHelptextsVerify = Join-Path $repo "scripts\verify-helptexts.mjs"
$script:RanHelptexts = $false
foreach ($script2 in @($psHelptexts, $psHelptextsTs)) {
  if (-not (Test-Path $script2)) { continue }
  $hLog = Join-Path $env:TEMP ("helptexts-" + [guid]::NewGuid().ToString("N") + ".log")
  $hErr = $hLog + ".err"
  $hRun = Start-Process -FilePath $node -ArgumentList @($script2) -Wait -PassThru -NoNewWindow -RedirectStandardOutput $hLog -RedirectStandardError $hErr
  foreach ($f in @($hLog, $hErr)) { if (Test-Path $f) { Get-Content $f | ForEach-Object { if ($_.Trim()) { Log ("  helptexts: " + $_) } }; Remove-Item $f -Force } }
  if ($hRun.ExitCode -ne 0) { throw ("шаг подсказок не удался: " + (Split-Path $script2 -Leaf) + " (exit " + $hRun.ExitCode + ")") }
}
if (Test-Path $psHelptextsVerify) {
  $vLog = Join-Path $env:TEMP ("helptexts-verify-" + [guid]::NewGuid().ToString("N") + ".log")
  $vRun = Start-Process -FilePath $node -ArgumentList @($psHelptextsVerify, "--quiet") -Wait -PassThru -NoNewWindow -RedirectStandardOutput $vLog -RedirectStandardError ($vLog + ".err")
  foreach ($f in @($vLog, ($vLog + ".err"))) { if (Test-Path $f) { Get-Content $f | ForEach-Object { if ($_.Trim()) { Log ("  helptexts: " + $_) } }; Remove-Item $f -Force } }
  # Неполный перевод не должен ломать сборку: это предупреждение в логе, а строгая проверка - в синхронизации.
  if ($vRun.ExitCode -ne 0) { Log "  ВНИМАНИЕ: словари подсказок неполные (см. строки выше), сборка продолжается" }
}

# 0c. переводы настроек ядра (base\i18n\translations\*.json). Они встраиваются в
#     бинарник через go:embed, генерировать нечего - проверяем только согласованность
#     набора ключей с en.json. Как и подсказки, неполный перевод не ломает сборку:
#     это предупреждение в логе, строгая проверка живёт в sync-upstream.ps1.
$psCoreI18nVerify = Join-Path $repo "scripts\verify-core-i18n.mjs"
if (Test-Path $psCoreI18nVerify) {
  $cLog = Join-Path $env:TEMP ("core-i18n-verify-" + [guid]::NewGuid().ToString("N") + ".log")
  $cRun = Start-Process -FilePath $node -ArgumentList @($psCoreI18nVerify, "--quiet") -Wait -PassThru -NoNewWindow -RedirectStandardOutput $cLog -RedirectStandardError ($cLog + ".err")
  foreach ($f in @($cLog, ($cLog + ".err"))) { if (Test-Path $f) { Get-Content $f | ForEach-Object { if ($_.Trim()) { Log ("  ядро: " + $_) } }; Remove-Item $f -Force } }
  if ($cRun.ExitCode -ne 0) { Log "  ВНИМАНИЕ: переводы настроек ядра неполные (см. строки выше), сборка продолжается" }
}

$ng = Join-Path $repo "desktop\angular"
$env:NODE_ENV = "production"

if (-not $SkipLibs) {
  # npm-скрипт build-libs использует cross-env, который в окружении без PATH к
  # node_modules\.bin не находится. Собираем библиотеки напрямую через ng.js.
  $ngCli = Join-Path $ng "node_modules\@angular\cli\bin\ng.js"
  Run $node @($ngCli, "build", "--configuration", "production", "@safing/ui") $ng
  Run $node @($ngCli, "build", "--configuration", "production", "@safing/portmaster-api") $ng
}

if (-not $SkipUi) {
  if (Test-Path (Join-Path $ng "dist")) { Remove-Item (Join-Path $ng "dist") -Recurse -Force -ErrorAction Ignore }
  Run $node @((Join-Path $ng "node_modules\@angular\cli\bin\ng.js"), "build", "--configuration", "production", "--base-href", "/ui/modules/portmaster/") $ng
  $zipOut = Join-Path $OutDir ("portmaster-ru-" + $Version + ".zip")
  if (Test-Path $zipOut) { Remove-Item $zipOut -Force }
  Run "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", (Join-Path $repo "scripts\\pack-ui.ps1"), "-Out", $zipOut) $repo
  Log ("zip: " + $zipOut + " size=" + (Get-Item $zipOut).Length)
}

if (-not $SkipCore) {
  $coreOut = Join-Path $OutDir ("portmaster-core-" + $Version + "-ru.exe")
  $coreVersion = $Version
    $coreBuildSource = "Portmaster_RUS_Community_Build"
    $coreBuildTime = (Get-Date).ToUniversalTime().ToString("yyyy-MM-dd HH:mm:ss")
    # Version metadata is injected via ldflags, otherwise base/info reports "0.0.0"
    # and the community update channel can not compare versions.
    $coreLdFlags = "-X github.com/safing/portmaster/base/info.version=$coreVersion -X github.com/safing/portmaster/base/info.buildSource=$($coreBuildSource -replace ' ','_') -X github.com/safing/portmaster/base/info.buildTime=$($coreBuildTime -replace ' ','_')"
    if ($Revision -gt 0) {
      $coreLdFlags += " -X github.com/safing/portmaster/base/info.revision=$Revision"
      Log ("core revision: " + $Revision)
    }
    # -buildvcs=false: без флагов VCS Go вшивает в бинарник commit/time/dirty штамп,
    # поэтому пересборка из того же тега давала другой SHA-256. С флагом байты
    # совпадают с опубликованным артефактом (проверено на 2.2.9-r11).
    Run $go @("build", "-buildvcs=false", "-ldflags", $coreLdFlags, "-o", $coreOut, "./cmds/portmaster-core") $repo
  Log ("core: " + $coreOut + " size=" + (Get-Item $coreOut).Length)
  Log ("core sha256-16=" + (Get-Sha256Hex $coreOut).Substring(0,16))
}
Log "=== build done ==="
