<#
.SYNOPSIS
  Проверка установленной сборки Portmaster RUS: файлы, службы, версия ядра, API,
  локализация ядра и UI. Только читает, ничего не меняет.

.DESCRIPTION
  Запускается после установки (или в любой момент) и отвечает на вопрос «та ли сборка
  реально стоит на машине». Проверяет то, что нельзя увидеть в файлах: отдаёт ли UI
  реестр языков, знает ли ядро ключ filter/excludePaths, отвечает ли перечисление каталогов,
  переводит ли ядро подписи настроек на ?lang=<код>, не считает ли установленную версию
  обновлением.

  ЧТО ИМЕННО НЕ ПРОВЕРЯЕТСЯ НА ОБЫЧНОЙ МАШИНЕ (core/devMode = false):
    Эндпоинты канала обновлений и перечисления каталогов зарегистрированы в ядре с
    PermitUser: их читает приложение, авторизованное в API. Анонимный запрос (этот
    скрипт, curl) получает 403, пока core/devMode выключен. Поэтому два пункта честно
    печатают WARN, а не FAIL, и вот что при этом остаётся непроверенным:
      - "4) канал обновлений": channel, currentVersion, availableVersion, isNewer не
        сверяются с ожидаемой версией; в частности НЕ проверяется правило "установленная
        сборка не должна считаться обновлением" (isNewer);
      - "8) выбор папок": эндпоинт /api/v1/fs/dirs не вызывается вообще - ни список
        томов, ни подпапки для диалога исключённых папок не проверяются.
    Прогнать эти два пункта по-настоящему можно, включив core/devMode=true в
    C:\ProgramData\Portmaster\config.json и перезапустив службу PortmasterCore
    (для этого и существует шаг live-install в scripts\run-all-checks.ps1 -Live).
    Остальные пункты (файлы и SHA-256, версия ядра, службы и порт, ключи конфигурации,
    переводы подписей, реестр языков и словари установленного UI) от devMode не зависят.

   ОГРАНИЧЕНИЕ КАНАЛА: авто-проверки на канале community НЕТ. В ядре
   service/core/update_config.go:219-220 (autoCheck := enableSoftwareUpdates() && officialChannel)
   гасит её, а единственный вызов community.Check - HTTP-эндпоинт
   service/core/community_api.go:96. Поэтому пункт 4 проверяет только РУЧНОЙ путь
   (GET /api/v1/updates/community и POST .../check): "канал сам сообщит о новой версии"
   этим скриптом не проверяется и пока не работает (docs/UPDATE-CHANNEL.md, §3.1.1).

.PARAMETER ExpectVersion
  Ожидаемая версия ядра, например 2.2.9-r13 (строка, которую печатает
  portmaster-core.exe version). По умолчанию НЕ задана: скрипт берёт текущую
  установленную версию - сначала из "portmaster-core.exe version", затем из
  /api/v1/updates/community. Так проверка не врёт после каждой новой ревизии
  (прежний дефолт 2.2.9-r11 на живой r13 давал exit 3 "ожидалась 2.2.9-r11").
  Задавайте явно, когда нужно убедиться, что стоит именно эта версия.

.PARAMETER Manifest
  Манифест релиза (manifest-2.2.9.json). Если задан — SHA-256 файлов сверяются с ним.

.PARAMETER Target
  Каталог установки, по умолчанию C:\Program Files\Portmaster.

.PARAMETER BaseUrl
  Адрес API/UI ядра, по умолчанию http://127.0.0.1:817.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\verify-install.ps1
  # ожидаемая версия определяется по установленному ядру

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\verify-install.ps1 -ExpectVersion 2.2.9-r13 -Manifest ..\work\build\v2.2.9\manifest-2.2.9.json
  # строгая проверка: версия задана вручную, суммы сверяются с манифестом релиза

.NOTES
  Коды выхода:
    0 - всё сходится;
    1 - непойманная ошибка PowerShell (скрипт упал до явного exit);
    2 - не поднялся API (порт 817 не отвечает);
    3 - найдены расхождения (в том числе не удалось определить ожидаемую версию:
        тогда в списке будет просьба указать -ExpectVersion).
#>
param(
  # Пусто = "текущая установленная версия": определяется в пунктах 2 и 4.
  [string]$ExpectVersion = '',
  [string]$Manifest     = '',
  [string]$Target       = '',
  [string]$BaseUrl      = 'http://127.0.0.1:817'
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
elseif ($env:PATH -notlike ('*' + $__sysPath + '*')) { $env:PATH = $__sysPath + ';' + $env:PATH }

try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
$ErrorActionPreference = 'Continue'

# Второй копии восстановления окружения здесь больше нет: правки в нижней копии
# терялись (блок выше выполняется первым), а нужны только ProgramData (config.json)
# и каталог установки - оба уже восстановлены выше.
$problems = New-Object System.Collections.ArrayList
$warnings = New-Object System.Collections.ArrayList
$checks = 0

function Say([string]$m) { Write-Host $m }
function Ok([string]$m)   { $script:checks++; Write-Host ('  OK   ' + $m) }
function Fail([string]$m) { $script:checks++; [void]$problems.Add($m); Write-Host ('  FAIL ' + $m) -ForegroundColor Red }
function Warn([string]$m) { [void]$warnings.Add($m); Write-Host ('  WARN ' + $m) -ForegroundColor Yellow }
function Hash([string]$p) { (Get-Sha256Hex $p).ToUpper() }

if (-not $Target) { $Target = Join-Path $env:ProgramFiles 'Portmaster' }

Say '=== проверка установленной сборки ==='
Say ('каталог: ' + $Target)
if ($ExpectVersion) {
  Say ('ожидается версия: ' + $ExpectVersion)
} else {
  Say 'ожидается версия: не задана - возьму текущую установленную (или укажите -ExpectVersion)'
}
Say ''

# --- 1. файлы -----------------------------------------------------------------
Say '1) файлы'
$zip  = Join-Path $Target 'portmaster.zip'
$core = Join-Path $Target 'portmaster-core.exe'
$want = @{}
if ($Manifest) {
  if (-not (Test-Path -LiteralPath $Manifest)) { Fail ('нет манифеста: ' + $Manifest) }
  else {
    try {
      $m = Get-Content -LiteralPath $Manifest -Raw | ConvertFrom-Json
# У релизного манифеста корень - Artifacts/Filename/SHA256, а у минимального
      # (RusManifest.artifacts) - artifacts/filename/sha256. Раньше скрипт читал только
      # вторую форму и на настоящем манифесте падал с 'индекс массива вычислен как NULL':
      # у него нет поля Name, есть Filename.
      $arts = @()
      if ($m.PSObject.Properties.Name -contains 'Artifacts') { $arts = @($m.Artifacts) }
      elseif ($m.RusManifest -and ($m.RusManifest.PSObject.Properties.Name -contains 'artifacts')) { $arts = @($m.RusManifest.artifacts) }
      foreach ($a in $arts) {
        $fname = ''
        if ($a.PSObject.Properties.Name -contains 'Filename') { $fname = [string]$a.Filename }
        elseif ($a.PSObject.Properties.Name -contains 'filename') { $fname = [string]$a.filename }
        $sh = ''
        if ($a.PSObject.Properties.Name -contains 'SHA256') { $sh = [string]$a.SHA256 }
        elseif ($a.PSObject.Properties.Name -contains 'sha256') { $sh = [string]$a.sha256 }
        if ($fname -and $sh) { $want[$fname] = $sh.ToUpper() }
      }
      Say ('   манифест: ' + $Manifest + ', артефактов ' + $want.Count)
    } catch { Fail ('манифест не разобран: ' + $_.Exception.Message) }
  }
}
foreach ($f in @(@{p=$zip; n='portmaster.zip'}, @{p=$core; n='portmaster-core.exe'})) {
  if (-not (Test-Path -LiteralPath $f.p)) { Fail ('нет файла: ' + $f.p); continue }
  $size = (Get-Item -LiteralPath $f.p).Length
  $h = Hash $f.p
  if ($want.ContainsKey($f.n) -and $want[$f.n]) {
    if ($h -eq $want[$f.n]) { Ok ($f.n + ': sha256 ' + $h.Substring(0,12) + '…, ' + $size + ' б, совпадает с манифестом') }
    else { Fail ($f.n + ': sha256 ' + $h + ', в манифесте ' + $want[$f.n]) }
  } else { Ok ($f.n + ': ' + $size + ' б, sha256 ' + $h.Substring(0,12) + '… (манифест не задан)') }
}

# --- 2. версия ядра -----------------------------------------------------------
Say ''; Say '2) версия ядра'
if (Test-Path -LiteralPath $core) {
  try {
    $out = (& $core version 2>&1 | Out-String)
    $line = ($out -split "`n" | Where-Object { $_ -match '\d+\.\d+\.\d+' } | Select-Object -First 1)
    if ($line) {
      $line = $line.Trim()
      Say ('   portmaster-core.exe version -> ' + $line)
      $installed = ''
      if ($line -match '(\d+\.\d+\.\d+(-r\d+)?)') { $installed = $Matches[1] }
      if (-not $ExpectVersion -and $installed) {
        $ExpectVersion = $installed
        Say ('   -ExpectVersion не задан: ожидаю текущую установленную версию ' + $ExpectVersion)
      }
      if ($ExpectVersion -and $line -match [regex]::Escape($ExpectVersion)) { Ok ('версия совпадает с ожидаемой ' + $ExpectVersion) }
      elseif ($line -match '-(r\d+)$') { Fail ('стоит ' + $line + ', ожидалась ' + $ExpectVersion) }
      else { Fail ('в версии нет ревизии сборки: ' + $line + ' (ожидалась ' + $ExpectVersion + ')') }
    } else { Fail ('version не напечатал версию: ' + $out.Trim()) }
  } catch { Fail ('не удалось запустить portmaster-core.exe version: ' + $_.Exception.Message) }
}

# --- 3. службы и порт ---------------------------------------------------------
Say ''; Say '3) службы и порт'
$svc  = Get-Service PortmasterCore -ErrorAction SilentlyContinue
$kext = Get-Service PortmasterKext -ErrorAction SilentlyContinue
if ($svc) {
  if ($svc.Status -eq 'Running') { Ok ('PortmasterCore: ' + $svc.Status + ', запуск ' + $svc.StartType) } else { Fail ('PortmasterCore: ' + $svc.Status) }
  if ($svc.StartType -ne 'Automatic') { Warn ('PortmasterCore запускается как ' + $svc.StartType + ', а не Automatic') }
} else { Fail 'служба PortmasterCore не зарегистрирована' }
if ($kext) { Ok ('PortmasterKext: ' + $kext.Status + ', запуск ' + $kext.StartType) } else { Warn 'нет службы PortmasterKext (на некоторых конфигурациях драйвер не нужен)' }
$portOk = $false
for ($i = 0; $i -lt 10; $i++) {
  try { $c = New-Object System.Net.Sockets.TcpClient; $c.Connect('127.0.0.1', 817); $c.Close(); $portOk = $true; break } catch { Start-Sleep -Milliseconds 500 }
}
if ($portOk) { Ok 'порт 817 слушает' } else { Fail 'порт 817 не отвечает'; Say ''; Say 'API недоступен, дальше проверять нечего'; exit 2 }

# --- 4. канал обновлений ------------------------------------------------------
Say ''; Say '4) канал обновлений'
try {
  $st = Invoke-RestMethod -Uri ($BaseUrl + '/api/v1/updates/community') -TimeoutSec 15
  Ok ('канал: ' + $st.channel + ', установлено ' + $st.currentVersion + ', доступно ' + $st.availableVersion)
  if (-not $ExpectVersion -and $st.currentVersion) {
    # Файла ядра нет или version не ответил - версию берём из API (это и есть
    # установленная версия, ядро сообщает её само).
    $ExpectVersion = [string]$st.currentVersion
    Say ('   -ExpectVersion не задан: беру текущую версию из API: ' + $ExpectVersion)
  }
  if ($st.currentVersion -eq $ExpectVersion) { Ok ('API сообщает ожидаемую версию ' + $ExpectVersion) }
  else { Fail ('API сообщает версию ' + $st.currentVersion + ', ожидалась ' + $ExpectVersion) }
  if ($st.availableVersion -eq $ExpectVersion -and $st.isNewer -eq $true) { Fail 'установленная сборка считается обновлением (isNewer=true): будет предлагаться снова' }
  else { Ok ('isNewer=' + $st.isNewer + ' (обновление предлагается только если оно новее)') }
  if ($st.channel -eq 'community') { Ok 'действующий канал: наш репозиторий (community)' }
  elseif ($st.channel -eq 'off') { Warn 'действующий канал: off (проверка обновлений выключена)' }
  elseif ($st.channel -eq 'official') { Warn 'действующий канал: official (апстримный апдейтер затрёт локализацию)' }
  else { Warn ('действующий канал: ' + $st.channel) }
} catch {
  # Эндпоинты канала зарегистрированы с PermitUser: их читает приложение, которое
  # авторизуется в API. Анонимный запрос (curl, этот скрипт) получает 403, пока включён
  # core/devMode. Это не расхождение сборки, поэтому предупреждаем, а не падаем.
  if ($_.Exception.Message -match '\(403\)') {
    Warn 'статус канала не прочитан: эндпоинт требует авторизации приложения (анонимно доступен только при включённом core/devMode)'
  } else { Fail ('не прочитался статус канала: ' + $_.Exception.Message) }
}
if (-not $ExpectVersion) {
  # Ни ядро, ни API версию не отдали (нет файла, 403 из-за devMode=false): сравнение
  # с "текущей установленной" невозможно, поэтому просим версию явно, а не печатаем
  # пустое "ожидалась ".
  Fail 'не удалось определить ожидаемую версию (ни portmaster-core.exe version, ни API): укажите -ExpectVersion явно'
}

# --- 5. конфигурация: канал, исключённые папки --------------------------------
Say ''; Say '5) конфигурация ядра'
$opts = @()
try {
  $raw = Invoke-RestMethod -Uri ($BaseUrl + '/api/v1/config/options') -TimeoutSec 20
  $opts = @($raw)
  Ok ('опций в ответе: ' + $opts.Count)
} catch { Fail ('не прочитались опции: ' + $_.Exception.Message) }
if ($opts.Count -gt 0) {
  $exclude = $opts | Where-Object { $_.Key -eq 'filter/excludePaths' } | Select-Object -First 1
  if ($exclude) { Ok ('ключ filter/excludePaths зарегистрирован: "' + $exclude.Name + '"') }
  else { Fail 'в ядре нет ключа filter/excludePaths: исключённых папок в этой сборке нет' }
  $channel = $opts | Where-Object { $_.Key -eq 'core/updateChannel' } | Select-Object -First 1
  if ($channel) {
    $values = @($channel.PossibleValues | ForEach-Object { $_.value })
    if ($values -contains 'community') { Ok ('у core/updateChannel есть значение community (вариантов: ' + $values.Count + ')') }
    else { Fail 'у core/updateChannel нет значения community: переключателя на наш канал нет' }
  } else { Fail 'в ядре нет ключа core/updateChannel: переключателя канала нет' }
  $cfgPath = Join-Path $env:ProgramData 'Portmaster\config.json'
  if (Test-Path -LiteralPath $cfgPath) {
    $cfgText = Get-Content -LiteralPath $cfgPath -Raw
    if ($cfgText -match '"core/devMode"\s*:\s*true') { Warn 'в config.json включён core/devMode' } else { Ok 'core/devMode выключен' }
  } else { Warn ('нет файла конфигурации: ' + $cfgPath) }
}

# --- 6. локализация ядра ------------------------------------------------------
Say ''; Say '6) локализация настроек ядра'
function Get-OptionName([string]$lang, [string]$key) {
  try {
    $r = Invoke-RestMethod -Uri ($BaseUrl + '/api/v1/config/options?lang=' + $lang) -TimeoutSec 20
    $o = @($r) | Where-Object { $_.Key -eq $key } | Select-Object -First 1
    if ($o) { return [string]$o.Name }
    return ''
  } catch { return '' }
}
$nameRu = Get-OptionName 'ru' 'core/updateChannel'
if ($nameRu -match '[\u0400-\u04FF]') { Ok ('ru: core/updateChannel -> "' + $nameRu + '"') }
elseif ($nameRu) { Fail ('ru: подпись не переведена -> "' + $nameRu + '"') }
else { Fail 'ru: не удалось прочитать подпись core/updateChannel' }
$nameZh = Get-OptionName 'zh-CN' 'core/updateChannel'
if ($nameZh -match '[\u4e00-\u9fff]') { Ok ('zh-CN: core/updateChannel -> "' + $nameZh + '"') }
elseif ($nameZh) { Fail ('zh-CN: подпись не переведена -> "' + $nameZh + '"') }
else { Fail 'zh-CN: не удалось прочитать подпись core/updateChannel' }
$nameEn = Get-OptionName 'en' 'core/updateChannel'
if ($nameEn) { Ok ('en: core/updateChannel -> "' + $nameEn + '"') }

# --- 7. UI: реестр языков и словари ------------------------------------------
Say ''; Say '7) установленный UI'
function Get-Http([string]$url) {
  try {
    $r = Invoke-WebRequest -Uri $url -TimeoutSec 20 -UseBasicParsing
    return @{ ok = $true; code = [int]$r.StatusCode; body = [string]$r.Content }
  } catch { return @{ ok = $false; code = 0; body = $_.Exception.Message } }
}
$uiBase = $BaseUrl + '/ui/modules/portmaster/'
$idx = Get-Http ($uiBase + 'index.html')
if ($idx.ok -and $idx.body -match 'portmaster') { Ok 'index.html отдаётся' } else { Fail ('index.html не отдаётся: ' + $idx.code) }
$reg = Get-Http ($uiBase + 'assets/i18n/languages.json')
if ($reg.ok) {
  try {
    $regj = $reg.body | ConvertFrom-Json
    $codes = @($regj.languages | ForEach-Object { $_.code })
    Ok ('реестр языков: ' + $codes.Count + ' языков')
    foreach ($need in @('ru', 'en', 'zh-CN', 'ar', 'fa', 'hi', 'ja', 'ko')) {
      if ($codes -contains $need) { } else { Fail ('в реестре языков нет ' + $need) }
    }
    if ($codes.Count -ge 22) { Ok 'все 22 языка на месте' } else { Fail ('языков ' + $codes.Count + ', ожидалось 22') }
    $rtl = @($regj.languages | Where-Object { $_.dir -eq 'rtl' } | ForEach-Object { $_.code })
    if ($rtl.Count -gt 0) { Ok ('справа налево: ' + ($rtl -join ', ')) } else { Fail 'в реестре нет языков с dir=rtl' }
  } catch { Fail ('реестр языков не разобран: ' + $_.Exception.Message) }
} else { Fail ('реестр языков не отдаётся: ' + $reg.code) }
$ru = Get-Http ($uiBase + 'assets/i18n/ru.json')
if ($ru.ok) {
  try {
    $ruj = $ru.body | ConvertFrom-Json
    Ok ('ru.json отдаётся (' + $ru.body.Length + ' симв.)')
    if ($ruj.folderExclusions -and $ruj.folderExclusions.title) { Ok ('есть раздел исключённых папок: "' + $ruj.folderExclusions.title + '"') }
    else { Fail 'в ru.json нет раздела folderExclusions' }
    if ($ruj.common -and $ruj.common.save) { Ok ('есть общие строки: common.save = "' + $ruj.common.save + '"') } else { Fail 'в ru.json нет common.save' }
  } catch { Fail ('ru.json не разобран: ' + $_.Exception.Message) }
} else { Fail ('ru.json не отдаётся: ' + $ru.code) }
foreach ($code in @('ar', 'fa', 'zh-CN', 'hi', 'ja')) {
  $d = Get-Http ($uiBase + 'assets/i18n/' + $code + '.json')
  if ($d.ok -and $d.body.Length -gt 1000) { Ok ('словарь ' + $code + '.json отдаётся (' + $d.body.Length + ' симв.)') } else { Fail ('словарь ' + $code + '.json не отдаётся') }
}

# --- 8. выбор папок для исключений -------------------------------------------
Say ''; Say '8) выбор папок (исключённые папки)'
try {
  $dirs = Invoke-RestMethod -Uri ($BaseUrl + '/api/v1/fs/dirs?path=') -TimeoutSec 15
  $list = @($dirs.dirs)
  if ($list.Count -gt 0) { Ok ('перечисление каталогов работает, томов: ' + $list.Count + ' (' + (($list | ForEach-Object { $_.name }) -join ', ') + ')') }
  else { Fail 'перечисление каталогов вернуло пустой список' }
  if ($list.Count -gt 0) {
    $first = [string]$list[0].path
    $sub = Invoke-RestMethod -Uri ($BaseUrl + '/api/v1/fs/dirs?path=' + [uri]::EscapeDataString($first)) -TimeoutSec 20
    $subs = @($sub.dirs)
    if ($subs.Count -gt 0) { Ok ('подпапки ' + $first + ': ' + $subs.Count) } else { Warn ('в ' + $first + ' нет подпапок или нет прав: ' + ([string]$sub.error)) }
  }
} catch {
  if ($_.Exception.Message -match '\(403\)') {
    Warn 'перечисление каталогов не проверено: эндпоинт требует авторизации приложения (анонимно доступен только при включённом core/devMode)'
  } else { Fail ('перечисление каталогов не работает: ' + $_.Exception.Message) }
}

# --- итог ---------------------------------------------------------------------
Say ''
Say ('проверок: ' + $checks + ', расхождений: ' + $problems.Count + ', предупреждений: ' + $warnings.Count)
if ($problems.Count -eq 0) { Say ('ИТОГ: установленная сборка ' + $ExpectVersion + ' проверена, расхождений нет'); exit 0 }
Say 'РАСХОЖДЕНИЯ:'
foreach ($p in $problems) { Say ('  - ' + $p) }
exit 3
