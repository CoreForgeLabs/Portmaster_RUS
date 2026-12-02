# run-all-checks.ps1 — единый «светофор» проверок Portmaster RUS

Один вход для всех проверок репозитория: последовательный прогон шагов, полный
вывод в лог, короткие строки OK / FAIL / SKIP в консоль и сводная таблица в конце.
Скрипт read-only: ничего не устанавливает, службы не трогает, commit / push / reset
не делает. Единственный побочный эффект — каталог логов `..\work\logs`, то есть
`Portmaster_RUS\work\logs` рядом с репозиторием (вне дерева git, поэтому мусора в
`git status` не появляется). Хотите логи внутри репозитория — `-LogDir work\logs`
(этот каталог в `.gitignore`).

## Запуск

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\run-all-checks.ps1
```

Полезные варианты:

```powershell
# без UI-тестов и без живых шагов
... -File scripts\run-all-checks.ps1 -SkipUi -SkipLive

# только выбранные шаги (имена или маски -like)
... -File scripts\run-all-checks.ps1 -Only go-vet,i18n
... -File scripts\run-all-checks.ps1 -Only 'go-*'

# живые проверки установленной сборки (по умолчанию выключены)
... -File scripts\run-all-checks.ps1 -Live

# свой каталог логов (относительный путь считается от корня репозитория)
... -File scripts\run-all-checks.ps1 -LogDir ..\work\logs
```

## Параметры

| Параметр | Смысл |
| --- | --- |
| `-SkipGo` | не запускать `go-vet`, `go-fmt`, `go-test-core`, `go-test-i18n` |
| `-SkipI18n` | не запускать `i18n`, `i18n-gate`, `i18n-quality`, `ui-text`, `error-codes`, `core-i18n`, `helptexts` |
| `-SkipUi` | не запускать `ui-tests` |
| `-SkipLive` | не запускать живые шаги (они и так выключены без `-Live`) |
| `-Live` | включить `live-install` и `sync-dryrun` |
| `-Only <string[]>` | только перечисленные шаги; фильтры `-Skip*` игнорируются |
| `-LogDir <path>` | каталог логов, по умолчанию `..\work\logs` (рядом с репозиторием, вне дерева git) |

## Шаги

| № | Имя | Команда | Условие |
| --- | --- | --- | --- |
| 1 | `go-vet` | `go vet` по всем пакетам из `go list ./base/... ./service/...` (пакеты ebpf-перехвата помечены `//go:build linux`, на Windows в них нет собираемых файлов, и vet по ним — no-op с кодом 0) | не `-SkipGo` |
| 2 | `go-fmt` | `gofmt -l` по каталогам и файлам форка (base\api, base\i18n, base\config, base\notifications, service\updates\community, service\updates\community\installlock, service\core, service\firewall\filter-exclusions*.go, service\firewall\interception\ebpf) | не `-SkipGo` |
| 3 | `go-test-core` | `go test ./base/api/ ./base/config/ ./base/utils/ ./service/updates/ ./service/updates/community/... ./service/core/ ./service/firewall/ -count=1 -skip TestCallLimiter` | не `-SkipGo` |
| 4 | `go-test-i18n` | `go test ./base/i18n/ -count=1` | не `-SkipGo` |
| 5 | `i18n` | `node scripts/verify-i18n.mjs --strict` | не `-SkipI18n` |
| 6 | `i18n-gate` | `node scripts/verify-i18n-gate.mjs` | не `-SkipI18n` |
| 7 | `i18n-quality` | `node scripts/verify-i18n-quality.mjs` (дубли ключей, пустые значения, терминология) | не `-SkipI18n` |
| 8 | `ui-text` | `node scripts/verify-ui-text.mjs` — ищет английский текст в шаблонах и TS, не обёрнутый в `\| translate` (бренды и термины из исключений скрипта — не находки) | не `-SkipI18n` |
| 9 | `error-codes` | `node scripts/verify-error-codes.mjs` — паритет 12 кодов ошибок валидации: `base/config/errcode.go` ↔ `validation-error.ts` ↔ `config.errors.*` во всех 22 словарях | не `-SkipI18n` |
| 10 | `core-i18n` | `node scripts/verify-core-i18n.mjs` | не `-SkipI18n` |
| 11 | `helptexts` | `node scripts/verify-helptexts.mjs` + `node scripts/build-helptexts-ts.mjs --check` | не `-SkipI18n` |
| 12 | `ui-tests` | `ng test portmaster --watch=false --browsers=ChromeHeadless` (через `node node_modules/@angular/cli/bin/ng.js`) | не `-SkipUi` и есть `node_modules`, `@angular/cli`, `karma`, Chrome/Edge |
| 13 | `live-install` | `powershell -File scripts\verify-install.ps1 -ExpectVersion <версия из portmaster-core.exe version>` | только `-Live` |
| 14 | `sync-dryrun` | `powershell -File scripts\sync-upstream.ps1 -DryRun` | только `-Live` |

Внутри шага команды идут по порядку и останавливаются на первой красной.

## Что считается успехом

- Успех — код возврата `0` (для `ui-tests` / `live-install` / `sync-dryrun` то же).
- `verify-install.ps1` запускается с версией, которую сам установленный
  `portmaster-core.exe version` и сообщает, — сверять руками ничего не нужно.
- Ноль отработавших проверок (пустой `-Only`, либо все шаги в SKIP) — это КРАСНЫЙ результат: скрипт выходит с кодом 1 и пишет «ни одна проверка не отработала», а не «зелёный».
- Пропуск (SKIP) — шаг не запускался: нет зависимости (`node_modules`, `karma`,
  Chrome), нет установленного Portmaster, или не передан `-Live`. Пропуск
  печатается с причиной и на код выхода не влияет.
- Код выхода скрипта: `0` — ни одного FAIL, `1` — есть FAIL или не выбрано ни
  одного шага.

## Логи

`work\logs\checks-<yyyyMMdd-HHmmss>.log` (UTF-8, без BOM) — полный вывод каждой
команды, её cwd, код возврата и номер попытки, плюс финальный блок с итогами.
Причина FAIL в консоли берётся из вывода по приоритету маркеров (`--- FAIL`,
`Cannot find module`, `unhandled exception`, `error TS`, `ОШИБКА`, `ИТОГ:`, `panic:` …),
поэтому в светофоре видно конкретную строку, а не голое `FAIL`. Правила выбора:

1. сначала строка, которая **начинается** с маркера (`--- FAIL: TestX`);
2. потом строка, где маркер встречается внутри;
3. потом последняя строка, в которой есть буквы (то есть текст, а не числа).

Строки длиннее 300 символов без маркера отбрасываются: `go test` печатает дампы
чисел без переводов строк (`base/utils/stablepool_test.go:93` — 1000 чисел подряд),
и раньше такая строка попадала в сводку мусором вида `<nil><nil>550551552…`.
Если маркер внутри длинной строки всё-таки есть, берётся хвост от маркера, а не
начало строки. Если осмысленной строки нет вовсе, в сводке честное
«(в выводе нет осмысленной причины, смотрите лог)».

## Учтённые грабли

- **go и HOME.** Скрипт сам выставляет `HOME`, `USERPROFILE`, `GOPATH`,
  `GOMODCACHE` (последние — только если не заданы), поэтому go работает, даже
  если их нет в окружении. `go.exe` ищется в `C:\Program Files\Go\bin`, затем в PATH.
- **node вне PATH.** `node.exe` берётся из `C:\Program Files\nodejs\node.exe`,
  затем из PATH; `npx` не используется — `ng` вызывается напрямую через
  `node .../@angular/cli/bin/ng.js`, это offline и предсказуемо.
- **.mjs ждут корень репозитория.** Скрипт делает `Set-Location` в корень
  (папка на уровень выше `scripts`), а для `ui-tests` дополнительно переходит
  в `desktop/angular` и возвращается назад.
- **Кириллица.** В начале выставляются `[Console]::OutputEncoding = UTF-8` и
  `chcp 65001`, иначе вывод go / node приходит ромбиками. Для вложенного
  `powershell -File` (живые шаги) кодировка лога может остаться cp866 — код
  возврата от этого не зависит.
- **Пакеты ebpf.** Файлы `service/firewall/interception/ebpf/...` помечены
  `//go:build linux`, поэтому на Windows в этих пакетах нет собираемых файлов и
  `go vet` по ним — no-op с кодом 0. Отдельного исключения в скрипте нет: vet идёт
  по всем пакетам из `go list ./base/... ./service/...`. Это особенность
  репозитория, а не следствие правок.
- **Гонки кэша сборки.** Если вывод содержит `could not import`,
  `can't resolve import`, `connection reset` и подобное, команда один раз
  повторяется (в логе видно «попытка 1 из 2»). Так параллельные `go build`
  не красят светофор ложно.
- **Chrome для Karma.** Найденный Chrome/Edge подставляется в `CHROME_BIN`;
  если браузера нет — `ui-tests` уходит в SKIP с причиной, а не в FAIL.
- **Флейкующий `TestCallLimiter`.** В `base/utils` живёт апстримный тест ограничителя
  вызовов, который на этой машине падает примерно в 1 прогоне из 4
  (`concurrent execution!`, `unexpected high exec count: 17`). Пока тест не сделан
  устойчивым, `go-test-core` запускается с `-skip TestCallLimiter`, иначе светофор
  невоспроизводим. Прогнать вручную: `go test ./base/utils/ -run TestCallLimiter -count=1`;
  когда тест починят — `-skip` снимается.
- **Неполный `npm install`.** Если `ng test` падает с `Cannot find module 'karma-*'`,
  `'@angular/*'` или `'jasmine*'`, это неготовое окружение, а не сломанный тест:
  шаг становится SKIP с именем отсутствующего пакета. Ошибка сборки в самих
  `.spec.ts` (например `Cannot find module '@safing/...'`) остаётся FAIL.

## Пустое окружение

Скрипт сам готовит окружение, поэтому его можно запускать не только из обычной консоли,
но и из агента/службы/задачи планировщика, где переменных может не быть вовсе:

* `PATH` дополняется системными каталогами, `C:\Program Files\Go\bin`, `C:\Program Files\nodejs`, `C:\Program Files\Git\cmd`;
* `PATHEXT` дополняется до `.COM;.EXE;.BAT;.CMD` — без `.EXE` PowerShell отказывается запускать
  бинарники в конвейере (`Cannot run a document in the middle of a pipeline`), и шаг `go-vet`
  падал на `go list`;
* домашний каталог ищется по `USERPROFILE`, `HOME`, профилю Windows и, в крайнем случае, по
  `HOMEDRIVE\HOMEPATH`; из него выводятся `GOPATH`, `GOMODCACHE`, `GOCACHE`, `LOCALAPPDATA`.

Проверено запуском с окружением из трёх переменных (`SystemRoot`, `windir`, `ComSpec`) — все шаги зелёные.
