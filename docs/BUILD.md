# Сборка на Windows

Инструкция для машины, на которой переносилась локализация. Команды — PowerShell.

## Тулчейн

| Инструмент | Версия | Путь на этой машине |
|---|---|---|
| Node.js | v24.15.0 | `C:\Program Files\nodejs\node.exe` |
| npm | 11.12.1 | `C:\Program Files\nodejs\node.exe C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js` |
| Go | go1.25.4 + toolchain go1.26.3 | `C:\Program Files\Go\bin\go.exe` (в `C:\Program Files\Go\VERSION` — `go1.25.4`); toolchain go1.26.3 берётся из `C:\Users\Low\go\pkg\mod\golang.org\toolchain@v0.0.1-go1.26.3.windows-amd64` |
| Git | любая свежая | `HOME` и `USERPROFILE` должны быть заданы (см. ниже) |
| Python | не требуется | — |

Angular 16, TypeScript и `@ngx-translate/core 15` ставятся из `package.json` ([desktop/angular/package.json](../desktop/angular/package.json)) — отдельная установка CLI не нужна, используется `node_modules/@angular/cli`.

`go.mod` требует `toolchain go1.26.3`, а установленный в системе Go — go1.25.4, поэтому `go` подхватывает toolchain из кеша модулей. [`scripts/build-all.ps1`](../scripts/build-all.ps1) выбирает его явно (шаг «Выбор Go»), чтобы сборка не зависела от того, какой Go окажется первым в `PATH`.

```powershell
$env:HOME        = "C:\Users\Low"
$env:USERPROFILE = "C:\Users\Low"
# если node/go нет в PATH — вызывайте по абсолютным путям из таблицы
```

## 1. Исходники

```powershell
git clone https://github.com/CoreForgeLabs/Portmaster_RUS.git
cd Portmaster_RUS
git checkout ru-i18n-v2.2.9      # ветка с локализацией, наложенной на тег v2.2.9
```

Если переносите локализацию на новую версию апстрима с нуля:

```powershell
git remote add upstream https://github.com/safing/portmaster.git
git fetch upstream --tags
git checkout -B ru-i18n-v<версия> v<версия>
git cherry-pick <коммит-локализации>     # для v2.2.9 это 5393d7e
```

## 2. Каталог `src/assets` (обязательный шаг на Windows)

В апстриме `desktop/angular/src/assets` — симлинк на `..\assets` (git-тип `120000`). В нашем дереве этого пути **нет**: каталог перечислен в [desktop/angular/.gitignore](../desktop/angular/.gitignore) (`src/assets`) и в git не лежит, поэтому в свежем клоне на Windows его создаёт сборка.

`scripts\build-all.ps1` (шаг 0) делает всё, что нужно:

* прогоняет `scripts\gen-language-index.mjs` — реестр `assets/data/i18n/languages.json` пересобирается по факту наличия словарей;
* копирует в `desktop\angular\src\assets\i18n` **все** словари `assets\data\i18n\*.json`, а не только `en` и `ru`: сейчас это 22 словаря плюс сам `languages.json`.

Если собираете UI мимо `build-all.ps1`, повторите это руками:

```powershell
node scripts\gen-language-index.mjs
$i18n = 'desktop\angular\src\assets\i18n'
New-Item -ItemType Directory -Force -Path $i18n | Out-Null
Copy-Item 'assets\data\i18n\*.json' $i18n -Force    # 22 словаря + languages.json
```

Скопировать только `en.json` и `ru.json` (как требовалось до мультиязычности) теперь мало: в zip не попадёт `languages.json`, селектор языка окажется пустым, а остальные 20 языков будут откатываться на английский.

`desktop/angular/src/assets` уже указан в [desktop/angular/.gitignore](../desktop/angular/.gitignore), в коммит не попадёт.

Не копируйте сюда `assets/data/*` целиком: в 2.2.9 иконки, шрифты и карты отдаются из отдельного `assets.zip`, и лишние 400+ файлов только раздуют `portmaster.zip`.

## 3. Зависимости

```powershell
cd desktop\angular
npm install          # ~5 минут, ~1630 пакетов, создаёт package-lock.json
```

Если npm ругается на peer-зависимости: `npm install --legacy-peer-deps`.

## 4. Библиотеки

```powershell
npm run build-libs   # ng build --configuration production @safing/ui и @safing/portmaster-api
```

Скрипт использует `cross-env`, поэтому `NODE_ENV=production` в нём работает и в cmd/PowerShell (≈14 с + ≈5 с).

## 5. Приложение

```powershell
$env:NODE_ENV = "production"
node node_modules/@angular/cli/bin/ng.js build --configuration production --base-href /ui/modules/portmaster/
```

Результат — `desktop/angular/dist`. Сборка занимает ≈90 с.

Почему не `npm run build`: скрипт содержит `NODE_ENV=production ng build ...`, а такой синтаксис понимает только bash. В cmd/PowerShell строка упадёт — вызывайте `ng.js` напрямую (или `npx cross-env NODE_ENV=production ng build ...`).

### Шаг 0b: подсказки интерфейса (`helptexts`)

`build-all.ps1` перед сборкой UI прогоняет три скрипта из `scripts/` (молча пропускает, если файла нет):

| Скрипт | Что делает |
|---|---|
| `helptexts-to-json.mjs` | YAML `desktop/angular/src/i18n/helptexts.yaml` и `helptexts.ru.yaml` → `assets/data/helptexts/en.json`, `ru.json`. `--check` показывает расхождение, ничего не записывая |
| `build-helptexts-ts.mjs` | все `assets/data/helptexts/*.json` → `desktop/angular/src/i18n/helptexts.generated.ts`; отсутствующие у перевода ключи дозаполняет английским и печатает их список. `--check` сверяет, что модуль актуален |
| `verify-helptexts.mjs` | структура против `en.json`, пустые значения, изменённые `url`/`nextKey`, доля значений «как в en», письменность для нелатинских языков. `--allow-missing` — пропуски как предупреждения |

`verify-helptexts.mjs` в сборке **не валит** её (неполный перевод — предупреждение в логе), а в `sync-upstream.ps1` вызывается как проверка с `--allow-missing`.

### Шаг 0c: переводы настроек ядра (`base/i18n/translations`)

Файлы `<код>.json` (22 штуки, по 79 ключей) встраиваются в `portmaster-core.exe` через `go:embed` — генерировать при сборке нечего, поэтому шаг только проверяет контракт:

```powershell
node scripts\verify-core-i18n.mjs              # отчёт: языки, доля английских имён, письменность
node scripts\verify-core-i18n.mjs --quiet     # только предупреждения и проблемы (так зовёт build-all.ps1)
node scripts\verify-core-i18n.mjs --allow-missing   # новый язык без файла — предупреждение (так зовёт sync-upstream.ps1)
```

Проверяется: набор ключей как в `en.json` (лишние и недостающие — ошибка), непустые `name`/`description`, `category` там, где она есть в английском, доля имён, совпавших с английскими (`> 25%` — ошибка; для `--allow-missing` — предупреждение), доля нелатинских букв для `ar/fa/hi/ja/ko/ru/uk/zh-CN`. Код возврата `2` — есть проблемы.

После появления нового языка апстрима порядок такой: добавить файл `base/i18n/translations/<код>.json` (шаблон — `en.json`, пример перевода — `ru.json`, порядок ключей сохранять), прогнать проверку, `go test ./base/i18n/` — тесты требуют полный набор ключей и непустые значения во всех языках из встроенного каталога.

## 6. Упаковка `portmaster.zip`

В конвейере zip собирает `scripts\pack-ui.ps1` (его зовёт `build-all.ps1`, шаг 6): пути пишутся прямыми слэшами, и скрипт падает, если в архиве оказался `\`. Вручную — то же самое:

```powershell
Add-Type -AssemblyName System.IO.Compression.FileSystem
Remove-Item "\path\to\portmaster.zip" -ErrorAction Ignore
[IO.Compression.ZipFile]::CreateFromDirectory(
  (Resolve-Path "desktop\angular\dist"),
  "\path\to\portmaster.zip",
  [IO.Compression.CompressionLevel]::Optimal,
  $false)   # $false — не включать имя каталога dist в пути
```

Ожидаемый результат (эталон — zip из релиза 2.2.9-r11): **31 запись**, размер **1 742 232 б** (≈1,66 МиБ). Внутри — 8 файлов бандла (`main`, `polyfills`, `runtime`, `scripts`, `styles`, `vendor`, `index.html`, `3rdpartylicenses`) и каталог `assets/i18n`: **22 словаря** плюс реестр `languages.json`.

Обязательная проверка (сервер UI отдаёт `index.html` с кодом 200 вместо отсутствующего файла, поэтому проверять статус бесполезно):

```powershell
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [IO.Compression.ZipFile]::OpenRead("\path\to\portmaster.zip")
"записей: " + $z.Entries.Count
$z.Entries | Where-Object { $_.FullName -like "assets/i18n/*" } | Select-Object FullName, Length
$z.Dispose()
```

Должно быть **23 файла** в `assets/i18n/` — 22 словаря и `languages.json`; из них `ru.json` — **88 732 б**, `en.json` — **59 997 б**, `languages.json` — 3 382 б. Если словарей меньше или нет `languages.json` — вернитесь к §2: в `src/assets/i18n` скопированы не все словари.

Историческое: у сборки 2.2.9 без локализации было 1164 записи и ≈1,96 МБ (внутри `assets/i18n` только `en.json` и `ru.json`) — числа из [UPDATE-2.2.9.md](UPDATE-2.2.9.md) §5 к текущему конвейеру не относятся.

## 7. Ядро (Go)

Релизное ядро собирает `scripts\build-all.ps1` (шаг 7) — теми же флагами, что и опубликованные сборки:

```powershell
go build -buildvcs=false `
  -ldflags "-X github.com/safing/portmaster/base/info.version=2.2.9 -X github.com/safing/portmaster/base/info.buildSource=Portmaster_RUS_Community_Build -X github.com/safing/portmaster/base/info.buildTime=<UTC-время> -X github.com/safing/portmaster/base/info.revision=<N>" `
  -o ..\work\portmaster-core-2.2.9-ru.exe ./cmds/portmaster-core
```

`-buildvcs=false` обязателен: без него Go вшивает в бинарник VCS-отпечаток (commit/time/dirty), и пересборка из того же тега даёт другой SHA-256. Ревизия `-X ...revision=N` нужна всегда: без неё ядро сообщает `2.2.9`, считает себя новее любого релиза форка и предлагает установить уже установленную сборку.

Ядро 2.2.9-r11 — **44 260 352 б** (≈44,3 МБ, 42,2 МиБ); CGO не нужен (`CGO_ENABLED=0`, `GOOS=windows`, `GOARCH=amd64`, go1.26.3).

### Воспроизводимость ядра

Опубликованное ядро побайтово воспроизводится из исходников тега. Проверено 02.12.2026 на 2.2.9-r11: `buildTime` берётся из вывода `go version -m` на самом бинарнике, остальное — из дерева репозитория:

```powershell
go version -m ..\work\build\r11-final\portmaster-core-2.2.9-ru.exe   # печатает вшитые -ldflags
go build -buildvcs=false -ldflags "-X github.com/safing/portmaster/base/info.version=2.2.9 -X github.com/safing/portmaster/base/info.buildSource=Portmaster_RUS_Community_Build -X github.com/safing/portmaster/base/info.buildTime=2026-12-01_20:42:55 -X github.com/safing/portmaster/base/info.revision=11" -o ..\work\core-rebuild.exe ./cmds/portmaster-core
(Get-FileHash ..\work\core-rebuild.exe -Algorithm SHA256).Hash   # 4052C397EC7F06A7D8D7675CBAAA38D45F4F0AA4AF3C59FBC0C79B62B33CF8CB
(Get-Item ..\work\core-rebuild.exe).Length                      # 44260352
```

Ожидаемый SHA-256 для 2.2.9-r11 — `4052C397EC7F06A7D8D7675CBAAA38D45F4F0AA4AF3C59FBC0C79B62B33CF8CB`, размер 44 260 352 б (совпадает с дайджестом ассета в релизе). `buildTime` вшит в бинарник, поэтому побайтовое совпадение возможно только с той же отметкой времени: свежая сборка без неё даёт другой SHA-256 при тех же исходниках — это нормально, сверяйте размер и `go version -m`. А вот если хеш не совпал при сборке **без** `-buildvcs=false` — вы забыли флаг.

Быстрая проверка i18n-пакетов:

```powershell
go vet ./base/i18n ./base/api ./service/firewall
go version -m .\portmaster-core.exe | Select-Object -First 3
```

## 8. Установка собранного

Порядок и откат описаны в [README-RU.md](../README-RU.md#установка): обновить Portmaster до 2.2.9,
остановить службы, заменить `portmaster.zip` и `portmaster-core.exe` в `C:\Program Files\Portmaster`.

То же самое делает [scripts/deploy.ps1](../scripts/deploy.ps1) — **от администратора**, драйвер не
трогает. Он копирует артефакты из `..\work` в `C:\Program Files\Portmaster`, кладёт резервные копии
в `..\work\backup\install`, сверяет SHA-256 после копирования, поднимает службу и ждёт ответа API
(до трёх попыток, около 90 с). Коды возврата: **0** — установлено, служба и API отвечают; **2** —
сбой, файлы откачены из `.bak`, служба поднята; **3** — сбой и откат не удался (нужно вмешательство
человека). Лог — `..\work\deploy-<время>.log`. Флаги: `-Zip`, `-Core`, `-Target`, `-ZipOnly`,
`-CoreOnly`, `-NoRestart`.

## Быстрая пересборка одним скриптом

В репозитории есть [scripts/build-all.ps1](../scripts/build-all.ps1) — он делает шаги 2, 4, 5, 6 и 7 подряд и складывает артефакты рядом с репозиторием (в `..\work`):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-all.ps1            # всё
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-all.ps1 -SkipLibs  # UI без библиотек
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-all.ps1 -SkipUi    # только ядро
```

Слияние фрагментов переводов (`i18n-frag-*.json`) в словари:

```powershell
node scripts\merge-i18n-frags.mjs ..\work
node scripts\verify-i18n.mjs      # проверка симметрии en/ru, плейсхолдеров и неиспользуемых ключей
```

## Проверки перед публикацией

Ниже — минимум, который прогоняется перед каждым релизом. Все команды выполняются из корня
репозитория; если `node`/`go` не в PATH — вызывайте по абсолютным путям.

Всё перечисленное ниже одной командой: [scripts/run-all-checks.ps1](../scripts/run-all-checks.ps1).
Шаги: `go-vet`, `go-fmt`, `go-test-core`, `go-test-i18n`, `i18n`, `i18n-gate`, `i18n-quality`,
`core-i18n`, `helptexts`, `ui-tests` (headless-Chrome), а с `-Live` ещё `live-install` (`verify-install.ps1`) и
`sync-dryrun` (`sync-upstream.ps1 -DryRun` — только чтение: слияние, сборка и публикация не
запускаются, дерево не меняется). Флаги: `-SkipGo`, `-SkipUi`, `-SkipI18n`, `-SkipLive`, `-Live`,
`-Only <имена или маски>`, `-LogDir`. Пишет сводку и лог `work\logs\checks-<время>.log`; коды
возврата: 0 — всё зелёное, 1 — есть падения **или** не отработала ни одна проверка (все шаги в
SKIP — это не успех, такой прогон тоже красный).

Шаг `go-fmt` проверяет формат `gofmt -l` только по каталогам и файлам, которые ведёт форк
(ровно список `$relPaths` из `scripts\run-all-checks.ps1`): `base\api`, `base\i18n`,
`base\config`, `base\notifications`, `service\updates\community`,
`service\updates\community\installlock`, `service\core`, `service\firewall\filter-exclusions.go`,
`service\firewall\filter-exclusions_test.go`, `service\firewall\interception\ebpf`. Апстримные файлы в него не входят
сознательно: Windows-чекаут держит в них CRLF, и `gofmt` считает их неотформатированными, хотя
переводу подлежит апстрим, а не форк. Поскольку `gofmt -l` выходит с кодом 0 даже когда печатает
имена, шаг сам разбирает вывод: непустой список файлов — красный. Файлы, которые принесло слияние,
по-прежнему проверяет `sync-upstream.ps1`.

### Словари

```powershell
node scripts\verify-i18n.mjs --strict         # человекочитаемый отчёт; exit 1 при реальных проблемах
node scripts\verify-i18n-gate.mjs --repo .    # гейт для автоматики; exit 0/1/2
node scripts\verify-i18n-quality.mjs          # качество: паритет, плейсхолдеры/теги, пустые, дубли, «не переведено»; exit 1 при ошибках
node scripts\verify-core-i18n.mjs             # настройки ядра: ключи, пустые значения, письменность; exit 2 при проблемах
```

Ожидаемо (снимок на 01.12.2026): **22 языка, по 1167 ключей**, у всех совпадает набор ключей,
0 пустых значений, 0 расхождений плейсхолдеров, `проблем нет`, гейт печатает
`en=1167 ru=1167 identical=14/40` и код 0. Значения, совпавшие с английскими, — это бренды и
термины (DNS, SPN, Portmaster, Free/Plus/Pro, GitHub Issues, IPv4/IPv6, названия каналов), они
так и должны совпадать; порог `identical=40` для русского учитывает ровно такие строки.

`--strict` дополнительно сверяет два источника подписей настроек: файлы ядра
`base/i18n/translations/<код>.json` и словари UI (`config.<key>.name/description` в
`assets/data/i18n/<код>.json`). Проверяется, что у каждого из 79 ключей ядра (кроме служебного
`template/language`) есть непустая подпись в словаре UI каждого языка, и что у переключателя
канала обновлений (`core/updateChannel`) во всех языках есть подписи значений
`community`/`official`/`off` — иначе в списке выбора видны английские коды. Снимок:
`подписи в словарях UI: 22 из 22 языков без пропусков`, `переключатель канала: подписи значений
есть в 22 из 22 языков`.

`verify-i18n-quality.mjs` проверяет качество данных, а не структуру: паритет ключей, плейсхолдеры
и HTML-теги, пустые значения, дубли ключей в сыром JSON, наличие переводов для `ar`/`fa`. Снимок:
`ошибок 0, предупреждений 20` (все — «не переведено», от 1% у `zh-CN` до 4,6% у `de`), код 0;
предупреждения валят прогон только с `--strict`.

### Тесты ядра

```powershell
go test ./base/api/ ./base/config/ ./base/utils/ ./service/updates/ ./service/updates/community/... ./service/core/ ./service/firewall/ -count=1
go vet  ./base/... ./service/...
```

Проверено 02.12.2026 перед r13: восемь пакетов `ok`, `go vet` по всем `base/...` и `service/...` без
замечаний. Что прикрыто:

| пакет | что проверяют тесты |
|---|---|
| `base/config` | аддитивное сохранение (несколько ключей подряд не затирают друг друга), коды ошибок валидации |
| `base/utils` | тир прав доступа не отбирает доступ у вызывающего процесса, DACL возвращается байт-в-байт |
| `service/updates` | установка и откат, purge-каталоги, права на файлы, чистка `.ru-update` / `.ru-old` |
| `service/updates/community` | канал форка: версии, манифест, белый список целей, лимиты загрузки, отсутствие системных вызовов; подпакет `installlock` — блокировка установки на уровне ОС |
| `service/firewall` | нормализация исключений и коды ошибок путей |
| `base/api` | `GET /v1/fs/dirs` отдаёт `code`/`params` вместе с текстом |

Пакеты `service/firewall/interception/ebpf/*` с r13 помечены `//go:build linux`. До этого на
Windows-тулчейне они не собирались (24 ошибки `./...`, `undefined: link.AttachTracing` и т. п.),
и `go vet` шёл с исключением этих пакетов. Теперь на Windows в них нет собираемых файлов, `go vet`
по ним — no-op, на Linux они проверяются как обычно, поэтому исключение из скрипта убрано.

**Исправлено в r13 (было «известное падение»):** `go test ./service/updates/` на Windows валил
`TestPerformUpdate` и `TestPerformUpdateRepairsCorruptedResourcesAtSameVersion` с
`... write temp dst file: ...: Access is denied`. Причина не в файловой блокировке:
`utils.EnsureDirectory` заменял DACL каталога целиком (`replace=true`, `inherit=false` плюс
`SE_DACL_PROTECTED`), и неэлевированный процесс — portable- или пользовательский запуск — терял
право создавать файлы в собственном каталоге. Починено в `base/utils/permissions_windows.go`:
тир применяется только если после него у процесса остаётся доступ, иначе прежний DACL
возвращается одним вызовом (SDDL до == после) и один раз на путь пишется `slog.Warn`; под
администратором/SYSTEM поведение прежнее. Проверено сравнением: на чистом `HEAD` те же два теста
падают (`Access is denied`), на текущем дереве — `PASS`.

**`TestOnceAgain`** (`base/utils`) требовал точное число исполнений (9…11) и был красным даже на
чистом `HEAD`: на быстром многоядерном стенде и при гранулярности таймера Windows (≈15 мс на
`sleep 10ms`) выходит 13–14. Тест переписан на свойства, которые он должен стеречь: функция
переисполняется и при этом не исполняется на каждый вызов (из 100 вызовов — меньше 100 исполнений).

### Живой тест канала обновлений (нужна сеть)

Обычные тесты канала работают с поддельными HTTP-ответами. Отдельно есть живой тест, который идёт настоящим кодом ядра в GitHub и проверяет опубликованный релиз; без переменной окружения он пропускается, поэтому `go test ./...` в сеть не ходит.

```powershell
$env:PORTMASTER_RU_LIVE=1
go test -tags live -run TestLiveCommunityChannel -v ./service/updates/community/
Remove-Item Env:PORTMASTER_RU_LIVE
```

Проверено 02.12.2026: `PASS` за 1,9 с — канал `community` видит `availableVersion = 2.2.9-r11`, тег `v2.2.9-r11`, текущая версия `2.2.9`, в релизе **5** ассетов, ответ не из кэша. Тест разбирает `manifest.json` (скачивается без BOM), сверяет `RusManifest.Tag` с тегом, канал в манифесте `stable-ru`, базу апстрима `2.2.9`, план установки — ровно два файла (`portmaster.zip`, `portmaster-core.exe`) с суммами и размерами из релиза, и повторную проверку по кэшу `ETag`. Это доказательство того, что ядро увидит релиз **до** установки на рабочую машину.

**Ограничение, которое этот тест не покрывает.** Проверка канала запускается только вручную:
в ядре `service/core/update_config.go:219-220` (`autoCheck := enableSoftwareUpdates() && officialChannel`)
гасит авто-проверку на канале `community`, а `community.Check` вызывается единственным
HTTP-эндпоинтом `service/core/community_api.go:96`. То есть тест доказывает, что ядро **увидит**
опубликованный релиз, но не что оно **само** о нём сообщит: после публикации r14 пользователь
узнает о ней, только нажав «Проверить обновления». Разбор и план — `docs/UPDATE-CHANNEL.md`, §3.1.1.

Второй живой тест проверяет саму установку — во **временный** каталог, рабочая установка Portmaster не затрагивается:

```powershell
$env:PORTMASTER_RU_LIVE=1
go test -tags live -run TestLiveCommunityInstall -v ./service/updates/community/
```

Он скачивает настоящие `portmaster.zip` и `portmaster-core.exe` (~46 МБ), проверяет SHA-256 и размеры из манифеста, бэкап старых файлов, отсутствие `.ru-update`/`.ru-old`, наличие словарей `assets/i18n/{ru,en,ar}.json` внутри установленного zip и отказ при `confirm: false`. Проверено 01.12.2026 на установке `2.2.9-r7`: 2–3 с, `PASS`.

### Сборка UI

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-all.ps1 -SkipLibs -SkipCore
```

Ожидаемо: `exit=0`, в логе только предсуществующие предупреждения (бюджет бандла 4.91 МБ при лимите 4 МБ, CommonJS-зависимости `js-yaml-loader` и `data-urls`). Артефакт — `..\work\portmaster-ru-<версия>.zip`, записей 31, путей с обратными слэшами 0.

**Ревизия сборки (`-Revision`) и версия (`-Version`).** Имена артефактов и `info.version` берутся из `-Version`, строка версии ядра — из `-Revision`:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-all.ps1 -SkipLibs -Revision 8 `
  -OutDir ..\work\build\r8
```

`-Version` — базовая версия апстрима (`X.Y.Z`); по умолчанию определяется по последнему тегу
репозитория (`v2.2.9-r13` → `2.2.9`), поэтому руками править `2.2.9` в скрипте при переходе на
следующий апстрим не нужно. От неё зависят имена `..\work\portmaster-ru-<версия>.zip` и
`..\work\portmaster-core-<версия>-ru.exe` и `-X ...info.version=<версия>`.

`-Revision` — номер нашей ревизии (N из тега `v2.2.9-rN`); **по умолчанию 0**, то есть ядро
собирается без ревизии. Это не безобидно: ревизия уходит в ядро через
`-X github.com/safing/portmaster/base/info.revision=8`, а `info.VersionWithRevision()` собирает из неё `2.2.9-r8` — эту строку канал обновлений берёт как текущую версию. Без ревизии ядро сообщает `2.2.9` — ревизия текущей сборки теряется (0), а `2.2.9-rN` сравнивается как новее: канал предлагает установить уже установленный релиз после каждого перезапуска. Команда `portmaster-core.exe version` показывает `Portmaster 2.2.9-r8`; `versionNumber` для кода апстрима остаётся чистым semver (`2.2.9`), сборка из грязного дерева дополнительно помечается `dev build`. Скрипт сам пишет в лог предупреждение, если `-Revision` не задан: `ВНИМАНИЕ: -Revision не задан (0): ядро соберётся как 2.2.9 без ревизии`. Для релиза `-Revision` передавайте всегда (`sync-upstream.ps1` передаёт его сам вместе с `-Version` версии апстримного тега).

### Релиз

Публикатор проверяет себя сам: после загрузки ассетов `scripts\publish-release.ps1` вызывает `scripts\verify-release.mjs` и не считает релиз выпущенным, если проверка не прошла.

Коды возврата `publish-release.ps1`: **0** — успех; **2** — ошибка параметров или подготовки (нет каталога артефактов, нет токена, битый манифест: до публикации дело не дошло); **15** — релиз опубликован, но `verify-release.mjs` нашёл расхождения (причина строками `FAIL` в логе); **1** — публикация прервана исключением (тег на `origin` указывает на другой коммит, релиз не находится по тегу, git недоступен).

```powershell
# 1. публикация (или перепубликация) тега; последние строки лога — "проверка релиза: OK"
powershell -ExecutionPolicy Bypass -File scripts\publish-release.ps1 -Tag v2.2.9-r3 -Version 2.2.9 `
  -Revision 3 -UpstreamTag v2.2.9 -UpstreamVersion 2.2.9 `
  -ArtifactsDir ..\work\build\v2.2.9-r3 -NotesFile ..\work\release-notes-2.2.9-r3.md

# 2. та же проверка отдельно, для любого уже опубликованного релиза
node scripts\verify-release.mjs --tag v2.2.9-r11
node scripts\verify-release.mjs --tag v2.2.9-r11 --json                      # машинный вывод для CI
node scripts\verify-release.mjs --tag v2.2.9-r11 --commitish ca319f13        # ещё и тег → коммит

# 3. живое ядро должно увидеть новый тег
curl -s -X POST http://127.0.0.1:817/api/v1/updates/community/check
curl -s http://127.0.0.1:817/api/v1/updates/community
```

**Про `--dir`.** `verify-release.mjs` сверяет локальные файлы по именам ассетов (`portmaster.zip`, `portmaster-core.exe`), а `build-all.ps1` кладёт в `OutDir` файлы с версией в имени (`portmaster-ru-2.2.9.zip`, `portmaster-core-2.2.9-ru.exe`). Поэтому вызов `--dir ..\work\build\r11-final` даёт `exit 1` и `сверено локальных файлов: 0` с `FAIL: манифест: portmaster.zip: нет локального файла` — это не дефект сборки. Рабочих вариантов два: без `--dir` (сверка по дайджестам GitHub) или через каталог-вид с каноническими именами. Второе `publish-release.ps1` делает сам, собирая временный каталог жёстких ссылок:

```powershell
$view = Join-Path $env:TEMP "pmrus-verify-r11"
New-Item -ItemType Directory -Force -Path $view | Out-Null
New-Item -ItemType HardLink -Path "$view\portmaster.zip"      -Target (Resolve-Path "..\work\build\r11-final\portmaster-ru-2.2.9.zip") | Out-Null
New-Item -ItemType HardLink -Path "$view\portmaster-core.exe" -Target (Resolve-Path "..\work\build\r11-final\portmaster-core-2.2.9-ru.exe") | Out-Null
node scripts\verify-release.mjs --tag v2.2.9-r11 --dir $view --commitish ca319f13
# ожидаемо: "сверено локальных файлов: 2" и "OK: тег, состав ассетов, манифест, SHA-256 и размеры сходятся", exit 0
```

**Состав релиза — пять ассетов:** `portmaster.zip`, `portmaster-core.exe`, `manifest-2.2.9.json`, `manifest.json` (побайтово равен первому) и `channel-stable-ru.json` (тоже копия манифеста — запасной адрес `releases/latest/download/channel-<канал>.json`). Первые два имени канонические в каждом релизе: публикатор переименовывает файлы сборки при загрузке (код канонизации появился в `077f1e9b`, уже после публикации r11 — при публикации из более старого коммита имена уедут версионными, и `verify-release.mjs` такой релиз не примет).

Для публикации нужен GitHub-токен. Порядок поиска: `-Token`, `PORTMASTER_RU_GH_TOKEN`, `GITHUB_TOKEN`, DPAPI-файл `..\work\state\gh-token.dpapi`, `gh auth token` (если установлен `gh`), git credential manager — последний источник, на диске токен не хранится. Для запуска без человека (планировщик, служба) достаточно одного из постоянных источников, поэтому PATH и профиль пользователя не важны. Положить токен в DPAPI-файл (шифруется под текущего пользователя, на другой машине бесполезен):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\publish-release.ps1 -StoreToken `
  -TokenFile ..\work\state\gh-token.dpapi
```

Проверить, что публикатор найдёт токен в «пустом» окружении (без `gh` в PATH и без переменных):
`... publish-release.ps1 -Tag v2.2.9-r7 -Version 2.2.9 -Revision 7 -ArtifactsDir ..\work\build\r7-final -WhatIf`
— должен закончиться кодом 0 и строкой `WHATIF: релиз не создаётся`.

Что проверяет `verify-release.mjs`: тег и отсутствие `draft`; наличие всех обязательных
ассетов (`portmaster.zip`, `portmaster-core.exe`, `manifest-<версия>.json`, `manifest.json`),
их состояние и размер; что манифест скачивается, разбирается и приходит без метки BOM (с BOM его
не прочитает Go-ядро); совпадение `Version`,
`RusManifest.tag` и `revision` с тегом; что в манифесте не больше двух артефактов (установщик
ставит только `portmaster.zip` и `portmaster-core.exe`); корректность SHA-256 (64 hex) и
`https`-адресов из белого списка хостов GitHub; совпадение SHA-256 и размеров из манифеста с
дайджестами, которые посчитал GitHub; с `--dir` — побайтовое совпадение с локальными файлами
(имена файлов должны совпадать с именами ассетов, см. выше); с `--commitish` — что тег на GitHub
стоит на ожидаемом коммите. Коды возврата: 0 — всё сошлось, 1 — есть расхождения, 2 — проверить
не удалось.

**Что отключает `-SkipVerify` и что не отключает.** Флаг выключает ТОЛЬКО встроенный вызов
`scripts\verify-release.mjs` (код 15 — «опубликовано, но проверка не прошла»). Две проверки
по факту выполняются всегда, потому что от них зависит, увидит ли релиз канал обновлений:
«тег на `origin` указывает на собранный коммит» (`git ls-remote` с разыменованием
аннотированного тега) и «релиз находится по тегу и не черновик» (`GET /releases/tags/<tag>`
возвращает тот же релиз). Раньше весь этот хвост попадал под флаг, и публикатор возвращал 0 даже
при теге, уехавшем на другой коммит.

**Защита от подмены опубликованной сборки (`-ReplacePublished`).** До пересоздания тега
публикатор читает, что уже есть: локальный тег, тег на `origin` и релиз по тегу вместе с
`target_commitish`. Если любой из них указывает на ДРУГОЙ коммит, публикация отказывается с
кодом 2 и внятным текстом: иначе тег молча переставлялся в `origin` через `--force`, а ассеты
перезаписывались под тем же номером версии. Осознанная замена — `-ReplacePublished`
(изменения в тег и ассеты уходят в лог). Повторная публикация ТОГО ЖЕ коммита (дозаливка после
сбоя загрузки) разрешена без флага и остаётся идемпотентной. С `-WhatIf` отказ только
печатается (`WHATIF: реальный запуск отказался бы здесь с кодом 2`), код возврата 0.

Ожидаемо: в логе `проверка релиза: OK`; `/releases/latest` отдаёт новый тег, `digest` каждого
ассета равен локальному SHA-256, все `browser_download_url` отвечают 200; `check` возвращает
`newer community release available: <версия> (installed: <версия>)`, а `GET` — `isNewer: true`.

### Планировщик

```powershell
schtasks /Query /TN "\PortmasterRUS\SyncUpstream" /V /FO LIST
schtasks /Query /TN "\PortmasterRUS\PortmasterCoreWatchdog" /V /FO LIST
Get-Service PortmasterCore, PortmasterKext
```

Ожидаемо: у обеих задач `LastTaskResult = 0` и состояние `Ready`; служба и драйвер — `Running`.

У `\PortmasterRUS\SyncUpstream` два триггера: еженедельный (`-Weekly`, по умолчанию воскресенье 10:00) и вход в систему — второй нужен, чтобы пропущенный запуск не ждал неделю. Идемпотентность обеспечивает сам `sync-upstream.ps1`: если для последнего тега апстрима уже есть сборка, он выходит с кодом **0**, и планировщик считает это успехом.

Регистрация задач — [scripts/install-task.ps1](../scripts/install-task.ps1): задача синхронизации
создаётся от текущего пользователя, администратор не нужен; сторож от SYSTEM — его регистрация без
прав администратора пропускается с честным сообщением (`-SkipWatchdog` пропускает явно). Флаги:
`-WhatIf`, `-RunNow`, `-Unregister`, `-Time`, `-Day`, `-TaskPath`, `-Repo`.

Действие задачи — не сам `sync-upstream.ps1`, а короткая обёртка на PowerShell: она передаёт код
возврата синхронизации в Планировщик **без переприсвоения**, поэтому в истории задачи видно ровно
то, чем закончился прогон: 0 — «нечего делать» или успех, 2 — грязное рабочее дерево, 10–15 —
остальные сбои. Код 0 у самой `install-task.ps1` означает только «задача зарегистрирована».

Задача идёт от текущего пользователя (`LogonType = Interactive`), а не от SYSTEM: только так доступны DPAPI-файл с токеном и git credential manager. Побочное следствие — без входа в систему задача не запустится; `StartWhenAvailable = true` догоняет пропущенный запуск при следующем входе. Лимит выполнения — 2 часа, окно скрытое, вывод идёт в `..\work\logs\sync-<дата>.log`.

Сторож `\PortmasterRUS\PortmasterCoreWatchdog` живёт от SYSTEM с уровнем `Highest` и запускается раз в минуту; его журнал — `C:\ProgramData\Portmaster\watchdog.log`.

Проверять сторожевую задачу нужно от администратора: в сеансе без прав `Get-ScheduledTask` не показывает задачи SYSTEM-уровня, и это выглядит как «задача пропала», хотя она на месте.

## Типичные ошибки

| Симптом | Причина | Решение |
|---|---|---|
| `node : Имя "node" не распознано` | node не в PATH | вызывать `C:\Program Files\nodejs\node.exe` и `...\npm-cli.js` напрямую |
| `NODE_ENV=production : не является внутренней или внешней командой` | bash-синтаксис в `package.json` | вызывать `ng.js` напрямую или через `cross-env` |
| Сборка падает на `src/assets` / `Cannot find assets` | каталог `desktop\angular\src\assets` не создан (в git его нет) | пройти шаг 2 или собирать через `build-all.ps1` — он создаёт каталог сам |
| `bundle initial exceeded maximum budget ... 4.87 MB` | бюджет 4 МБ в `angular.json` | **предупреждение, не ошибка**; можно поднять `budgets` или игнорировать |
| `CommonJS ... js-yaml-loader` / `data-urls` | предупреждения webpack | игнорировать |
| `go: module cache not found: neither GOMODCACHE nor GOPATH is set` | не задан `HOME`/`USERPROFILE` | `$env:HOME = "C:\Users\Low"` и повторить |
| Установщик 2.2.9 в тихом режиме завис | живы служба/процесс Portmaster | `sc stop PortmasterCore`, `sc stop PortmasterKext`, `Stop-Process -Name portmaster*` перед запуском |
| В UI вместо русского — сырые ключи `monitor.splitTunnel` | словари не попали в zip | пересобрать по шагам 2 и 6 и проверить `assets/i18n` внутри zip: 22 словаря плюс `languages.json` |
| В UI пусто/белый экран после замены zip | битые бандлы или несовпадение версии UI и ядра | вернуть `portmaster.zip` из бэкапа, пересобрать из того же тега |
| Повторная публикация тега: `422 Unprocessable Entity` на манифесте | GitHub не разрешает два ассета с одинаковым именем | публикатор сам удаляет старые `manifest*.json` перед загрузкой; если ошибка осталась — удалить их в релизе вручную |
| Проверка сразу после публикации: «манифест ещё не совпадает с ассетами» / SHA-256 старого файла | ссылка `releases/download/...` минутy отдаёт прошлую копию перезаписанного ассета (CDN) | проверка качает манифест через API-эндпоинт ассета и повторяет до 8 раз; если не сошлось — это настоящая ошибка манифеста |
| Скачивание ассета отдаёт `404 BlobNotFound`, хотя файл в релизе | на адрес скачивания отправлен `Accept: application/vnd.github+json` (или `Cache-Control: no-cache`) — GitHub уводит запрос на устаревший blob | качать с обычным `Accept`, как это делает `verify-release.mjs` |
| Node-скрипт вернул `-1073740791` вместо кода выхода | `process.exit()` сразу после `fetch` в Node 24 на Windows | выставлять `process.exitCode` и давать процессу завершиться самому |
| Установка обновления падает с `invalid release manifest: invalid character 'ï' looking for beginning of value` | манифест записан с меткой BOM (`Set-Content -Encoding UTF8` в PowerShell 5.1), а `encoding/json` в Go её не пропускает | публикатор пишет файл через `UTF8Encoding($false)`, ядро срезает BOM в `ParseManifest`; `verify-release.mjs` валит релиз, если манифест с BOM |
| Проверка обновлений: `500`, в теле `API rate limit exceeded` | анонимный лимит GitHub — 60 запросов в час на адрес, общий адрес (NAT/CGNAT/VPN) выгорает за минуты | ядро кэширует документ релиза с `ETag` и при `403`/`429` отдаёт последний известный релиз (`stale`); для ручных проверок из консоли используйте токен |
| `pattern ./base/i18n/...: directory prefix base\i18n does not contain main module` | `sync-upstream.ps1` запускали не из корня репозитория, а go/ng/`build-all.ps1` работают от текущего каталога | скрипт сам переходит в корень репозитория (`Set-Location`) |
| `unable to auto-detect email address` на `git merge` / `git commit` | в копии репозитория нет `user.name`/`user.email`: в рабочем репозитории они прописаны локально, глобальных нет | скрипт берёт автора последнего коммита и пишет идентичность локально |
| `flag provided but not defined: -l` на шаге gofmt | у `go fmt` нет ключа `-l` (он есть у `gofmt`) | проверка идёт `gofmt.exe` из каталога go и только по файлам, которые принесло слияние |
| `merge ... не выполнен и конфликтных файлов нет` (код 11) | слияние упало не из-за конфликта: идентичность, `index.lock`, права | в логе виден настоящий вывод git; реальный конфликт по-прежнему даёт код 10 и отчёт |
| Служба поднялась в момент копирования: «файл используется другим процессом», `portmaster.zip` новый, ядро старое | сторожевой таск `\PortmasterRUS\PortmasterCoreWatchdog` перезапускает ядро каждую минуту и успевает занять файл между `Stop-Service` и `Copy-Item` | отключить таск на время замены, копировать оба файла и сверять SHA-256 с манифестом, при расхождении откатывать оба (см. «Ручная замена файлов на живой машине») |
| `Get-ScheduledTask` не показывает сторожевой таск, `schtasks /query` пишет «не удалось найти указанный файл» | таск зарегистрирован от SYSTEM в `\PortmasterRUS\`, и обычный пользователь не имеет прав на чтение его описания — он не удалён, а не виден | проверять задачи от администратора: в сеансе без прав задача отсутствует в выводе, а от SYSTEM она `Ready` и идёт раз в минуту |
| `verify-install.ps1 -Manifest`: «манифест не разобран: Сбой операции индексирования, индекс массива вычислен как NULL» | скрипт брал из манифеста поле `name`, а в релизном манифесте оно `Filename` (`Artifacts` вместо `artifacts`) | исправлено: разбираются обе формы манифеста |
| Публикатор завершился кодом `1`, лог оборван на строке «проверяю опубликованный релиз по факту» | `ErrorActionPreference = "Stop"` превращает запись дочернего node в stderr в terminating error, поэтому причина не попадала в лог | исправлено: на время вызова проверки stderr не валит скрипт, проверка получает токен, ошибка приводит к коду 15 с текстом `FAIL` |

### Уборка рабочего каталога

Все сборки, логи и доказательства лежат в `work/` рядом с репозиторием (в git не попадают).
Раскладку и правила описывает [../work/README.md](../work/README.md). Уборка — одним скриптом:

```powershell
# план: что будет удалено, ничего не трогая
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\tidy-work.ps1

# удалить: оставить 2 последние сборки и 2 последние пары бэкапов установки
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\tidy-work.ps1 -Apply

# плюс черновики прогонов (профили браузера, дампы CDP, work/tmp) и кэш Angular
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\tidy-work.ps1 -Apply -PurgeScratch -PurgeCaches
```

Скрипт не удаляет `work/reports` (отчёты раундов), `work/audit` (доказательства аудита),
`work/logs` и `work/state` (`sync-state.json`, токен). Уборка 02.12.2026 освободила около 11 ГБ
(2,6 + 6,3 + 1,6 + 0,19 = 10,7 ГБ по раскладке ниже): профили браузера и дампы CDP — 2,6 ГБ,
кэш Angular — 6,3 ГБ, старые сборки и бэкапы — 1,6 ГБ, распакованный установщик апстрима — 192 МБ.

## Проверка установленной сборки

После копирования артефактов в `C:\Program Files\Portmaster` сборка проверяется без ручных curl-ов:

```powershell
# ожидаемая версия = текущая установленная (из portmaster-core.exe version, затем из API)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\verify-install.ps1
# строгая проверка: версия задана вручную, суммы сверяются с манифестом релиза
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\verify-install.ps1 `
  -ExpectVersion 2.2.9-r13 -Manifest ..\work\build\v2.2.9\manifest-2.2.9.json
```

`-ExpectVersion` по умолчанию **не задан**: скрипт берёт текущую установленную версию (сначала
`portmaster-core.exe version`, затем `/api/v1/updates/community`). Прежний дефолт `2.2.9-r11`
на живой r13 давал `exit 3` и «ожидалась 2.2.9-r11» — то есть скрипт краснел после каждой новой
ревизии на ровном месте. Задавайте версию явно, когда нужно убедиться, что стоит именно она.

Скрипт ничего не меняет и проверяет то, что видно только через API: ревизию сборки в `portmaster-core.exe version`, службы и порт 817, `/api/v1/updates/community` (версия и `isNewer`), ключи `core/updateChannel` и `filter/excludePaths`, перевод подписей ядра на `?lang=ru`/`zh-CN`, реестр 22 языков и словари в установленном UI, перечисление каталогов `/api/v1/fs/dirs`. Коды выхода: 0 — сходится, 1 — непойманная ошибка PowerShell, 2 — API не отвечает, 3 — расхождения. Старая сборка на этой машине (2.2.9 без ревизии) даёт ровно четыре расхождения: нет ревизии в версии, версия в API, `isNewer=true` для установленной сборки и непереведённая подпись `core/updateChannel` на zh-CN.

**Чего скрипт не проверяет на обычной машине.** Пункты «4) канал обновлений» и «8) выбор папок» на
машине с `core/devMode = false` печатают `WARN`, а не `FAIL`: эндпоинты
`/api/v1/updates/community` и `/api/v1/fs/dirs` зарегистрированы с `PermitUser` и на анонимный
запрос отвечают `403`. При этом НЕ проверяются: канал, `currentVersion`/`availableVersion` и
правило «установленная сборка не считается обновлением» (`isNewer`), а также перечисление томов и
подпапок для диалога исключённых папок. Чтобы прогнать эти два пункта по-настоящему, включите
`core/devMode=true` в `C:\ProgramData\Portmaster\config.json` и перезапустите службу
`PortmasterCore` (так делает шаг `live-install` в `run-all-checks.ps1 -Live`). Остальные пункты
от `devMode` не зависят.

## Ручная замена файлов на живой машине

Штатный путь обновления (`community.Install` в ядре) файлы перезаписывает не копированием, а
переименованием: скачивает артефакт во временный каталог, сверяет SHA-256, переименовывает старый
файл в `.old`, новый — на его место. Переименование проходит и для запущенного
`portmaster-core.exe`, поэтому блокировка файла возникает только при ручной замене «скопировать
поверх». Порядок, проверенный 01.12.2026 на обновлении до 2.2.9-r10:

1. Отключить сторожевой таск `\PortmasterRUS\PortmasterCoreWatchdog` (`Disable-ScheduledTask`).
   Без этого он поднимает службу раз в минуту: в 22:54:37 служба была `StartPending`,
   `Copy-Item` не смог перезаписать `portmaster-core.exe`, а `portmaster.zip` уже заменился —
   получилась пара «новый UI + старое ядро».
2. `Stop-Service PortmasterCore -Force`, дождаться `Stopped` (на r10 — 1 с), добить оставшийся
   процесс ядра, убедиться, что файл свободен.
3. Скопировать оба файла и сверить SHA-256 **обоих** с манифестом релиза. При любом расхождении
   вернуть оба файла из `.bak` и не запускать службу на разнородной паре.
4. `Start-Service PortmasterCore` и ждать API не дольше 20–30 с. Не поднялось — откат из `.bak`
   и запуск старого ядра: весь цикл укладывается в требование «откат за 30 секунд».
   Проверять состояние тасков только от администратора: сторожевой таск живёт от SYSTEM, и в
   сеансе без прав `Get-ScheduledTask` его просто не показывает (выглядит как «таск пропал»).
5. Проверить `portmaster-core.exe version` (ожидается `Portmaster 2.2.9-rN`), включить сторож
   обратно, перезапустить окно приложения, чтобы Tauri подхватил новый бандл UI.

Фактические замеры r10: остановка 1 с, копирование с проверкой 1 с, подъём API 4 с, вся
установка 11 с. Обвязка лежит в `..\work`: `deploy-r10.ps1` (проверки до и после),
`deploy-safe.ps1` (бэкап, пауза сторожа, сверка SHA-256 и откат),
`install-r10-step2.ps1` (доустановка после сбоя — им и ставили r10).

`-Manifest` у `verify-install.ps1` понимает обе формы манифеста: релизную
(`Artifacts` / `Filename` / `SHA256`) и минимальную (`artifacts` / `filename` / `sha256`).

