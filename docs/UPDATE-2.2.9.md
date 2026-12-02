# Перенос локализации на Portmaster v2.2.9

Дата переноса: 01.12.2026. База: тег `v2.2.9` (коммит `ba00f816`, 11.11.2026). Исходный коммит локализации: `5393d7e` (09.03.2026, поверх `v2.1.7`).

> **Документ исторический.** Он описывает перенос локализации на `v2.2.9` по состоянию на 01.12.2026.
> Числа в §5–§7 и §9.1 (1164 записи в zip, 1087–1142 ключа, 182 мёртвых ключа, покрытие 95–100%) —
> снимок того момента. Актуальные цифры для текущей сборки: 1167 ключей в 22 словарях, 157 мёртвых
> ключей, покрытие 95–100% (ниже всех `de` — 95%), `portmaster.zip` — 31 запись и 1 742 232 б, ядро —
> 44 260 352 б. Смотрите [README-RU.md](../README-RU.md) и [docs/BUILD.md](BUILD.md), §9 — про
> мультиязычность и канал обновлений, там же ссылки на актуальное описание.

## 1. Что изменилось в апстриме

Между `v2.1.7` и `v2.2.9`: **249 файлов, +13 989 / −1 388 строк**.

Из 77 файлов, затронутых коммитом локализации, апстрим изменил только **12** — остальные 65 файлов локализации легли на неизменённые версии:

| Файл | +/− в апстриме | Суть изменения |
|---|---|---|
| `desktop/angular/package-lock.json` | +783 / −509 | обычный апдейт зависимостей |
| `desktop/angular/package.json` | +6 / −1 | новые пакеты |
| `desktop/angular/src/app/app.module.ts` | +5 / −1 | новые модули/провайдеры |
| `layout/navigation/navigation.html` | +15 / −11 | новые пункты меню и описательные тултипы |
| `pages/app-view/app-view.html` | +3 / −0 | новая разметка |
| `pages/app-view/overview.html` | +1 / −0 | новая разметка |
| `pages/dashboard/dashboard.component.html` | +5 / −1 | обработчик `(stackClick)="openProfile($event)"` |
| `shared/config/generic-setting/generic-setting.ts` | +1 / −0 | новое поле |
| `shared/config/rule-list/rule-list.html` | +1 / −0 | новая разметка |
| `shared/edit-profile-dialog/edit-profile-dialog.html` | +5 / −1 | `type="button"` |
| `shared/netquery/connection-details/conn-details.html` | +12 / −1 | новое условие `conn.scope === scopes.Global && !!conn.tunneled` и блок Split Tunnel |
| `shared/notification-list/notification-list.component.html` | +5 / −3 | новая разметка |

Функционально в 2.2.9 появились: подсистема **Split Tunnel** (новый компонент `qs-use-splittun`, настройки `splittun/*`), настройки хостинга SPN (`spn/publicHub/*`), расширенные подсказки в навигации, изменение условий отображения в деталях соединения.

## 2. Конфликты и как они разрешены

Cherry-pick `5393d7e` на `v2.2.9`: **72 файла смержились автоматически** (12 новых, 59 изменённых, 1 удалённый симлинк), **5 конфликтов**.

| Файл | Решение |
|---|---|
| `desktop/angular/package-lock.json` | Взят lockfile из `v2.2.9`, затем `npm install` дописал `@ngx-translate/core ^15.0.0` и `@ngx-translate/http-loader ^8.0.0` (lockfileVersion 3, 1683 пакета). Конфликтный вариант сохранён вне репозитория. |
| `layout/navigation/navigation.html` | Сохранена структура 2.2.9 (разделители, порядок, `sfng-tooltip`) + блок выбора языка и все пайпы `translate`. Новые тултипы 2.2.9 переведены: 11 ключей `nav.tooltip*` (`tooltipCheckUpdates`, `tooltipViewChangelog`, `tooltipReloadUI`, `tooltipShowIntro`, `tooltipReinitSPN`, `tooltipLogoutCompletely`, `tooltipResetBroadcast`, `tooltipClearDNS`, `tooltipCleanupHistory`, `tooltipOpenDataDir`, `tooltipCopyDebugInfo`). |
| `pages/dashboard/dashboard.component.html` | Взяты локализованная подпись `[label]="'dashboard.recentTopConsumers' \| translate"` и новый обработчик 2.2.9; новых текстов в файле нет. |
| `shared/edit-profile-dialog/edit-profile-dialog.html` | `type="button"` из 2.2.9 + локализованная подпись `{{ 'dialogs.addNew' \| translate }}` (ключ существовал). |
| `shared/netquery/connection-details/conn-details.html` | Сохранено условие 2.2.9, локализован заголовок (`monitor.spnTunnel`), переведён новый блок Split Tunnel: `monitor.splitTunnel`, `monitor.routedThroughInterface`. |

Проверка: маркеров конфликта в `desktop/angular/src` нет; шаблоны проходят `parseTemplate` (`@angular/compiler`), JS/TS — `transpileModule`.

## 3. Что добавлено в переводе

Словарь UI: **762 → 872 ключа (+110)**, групп 21. Наборы `en` и `ru` идентичны: 0 ключей без перевода, 0 лишних.

| Источник | Что добавлено |
|---|---|
| Разрешение конфликтов | 11 тултипов навигации + 2 ключа Split Tunnel в деталях соединения |
| Netquery (хвост с 2.1.7) | 99 непереведённых строк было в 22 шаблонах: 38 закрыты существующими ключами, остальные — новыми (`monitor.*`, `search.*`, `prompts.*`); крупнейшие файлы: `conn-details.html` (40), `netquery.component.html` (16), `conn-row.html` (7), `searchbar.html` (5) |
| Новый split-tunnel | компонент `qs-use-splittun.html` переведён целиком |
| ActionIndicator и TS | `navigation.ts`: 30 сообщений (пауза, перезагрузка UI, SPN, DNS, история, обновления, уведомления, отладка) через `TranslateService`; `app-view.ts`: `apps.profileIdChanged`, `apps.profileRekeyed`; `netquery.component.ts`: `monitor.internalError`, `monitor.failedLoad*`; `config-settings.ts`: `subsystemName()` (`settings.subsystem.<ID>.name` с fallback) |
| Окно `/prompt` | `main.ts`: отдельный bootstrap с `TranslateModule` и логикой выбора языка (иначе окно оставалось английским) |
| Ядро | `base/i18n/translations/ru.json`: 59 → **77** записей, покрыты все 77 опций 2.2.9 (`splittun/*`, `spn/publicHub/*`, `template/language`), добавлены русские `category` (63 записи) |

Проверка покрытия: ни одна из 99 строк, найденных аудитом, больше не встречается в шаблонах как сырой текст.

## 4. Что осталось английским и почему

* **Технические значения** — IPv4/IPv6-адреса, `ID:`, ASN, порты, `ms`, `Mbit/s`: переводить нечего.
* **Бренды и термины** — Portmaster, SPN, Tor, DNS, TLS, QUIC, DoH, CIDR.
* **Горячие клавиши и имена полей API** — совпадают с тем, что видит пользователь в системе.
* **Имена настроек в UI** — кроме `filter/*` приходят из БД (`config:<key>`), словарь ядра на них не влияет; архитектурное ограничение описано в [README-RU.md](../README-RU.md#ограничения).
* **Мёртвые ключи** — в словаре остались неиспользуемые группы (`network`, `security`, `service`, часть `errors`/`time`); они не мешают, но при следующем переносе их можно вычистить.

## 5. Артефакты сборки 2.2.9

| Артефакт | Параметры |
|---|---|
| `portmaster.zip` (русский UI) | 1 976 293 б, **1164 записи** = 1162 файла официальной сборки 2.2.9 + `assets/i18n/en.json` + `assets/i18n/ru.json`; каталога `assets/` с иконками/картами внутри нет (они берутся из `assets.zip`); SHA-256 `F65075CEA22D2EE6…` |
| `portmaster-core.exe` | 43 684 352 б, `go1.26.3`, модуль `v1.6.36-0.20261111141113-ba00f816a40f+dirty` (сборка с доработкой «Исключённые папки»), SHA-256 `351A8A85AF254335…` |
| Проверка словарей в zip | SHA-256 `assets/i18n/{en,ru}.json` совпадает с `assets/data/i18n/{en,ru}.json`; оба — валидный JSON |

## 6. Как проверить перенос

1. `git diff --stat v2.1.7 v2.2.9` — увидеть объём изменений апстрима.
2. Число ключей: `node -e "const f=o=>Object.values(o).flatMap(v=>v&&typeof v==='object'?f(v):[1]);const j=require('./assets/data/i18n/ru.json');console.log(f(j).length)"` → **1167** (на момент переноса было 1087).
3. Отсутствие маркеров: `git grep -nE '^(<<<<<<<|=======|>>>>>>>)' -- desktop/angular/src` → пусто.
4. После установки: открыть Portmaster, переключить язык в навигации, проверить монитор соединений (кнопки и подписи), настройки → Split Tunnel, дашборд.

## 7. Установка на этой машине (01.12.2026)

* Установщик `Portmaster_2.2.9_x64-setup.exe /S` вернул **код 2** и не создал службу `PortmasterCore`: файлы и версия в реестре обновились (DisplayVersion 2.2.9, kext 2.1.2.0), но POSTINSTALL-хук [install_hooks.nsh](../desktop/tauri/src-tauri/templates/nsis/install_hooks.nsh) не выполнился. Итог: `sc query PortmasterCore` → службы нет, `portmaster.exe` запускает её через `ShellExecute runas` и без неё UI не открывается.
* Служба создана вручную — эквивалент `SimpleSC::InstallService "PortmasterCore" ... 16 2 '"$INSTDIR\portmaster-core.exe" --log-dir=%PROGRAMDATA%\Portmaster\logs'`:

  ```powershell
  New-Service -Name PortmasterCore `
    -BinaryPathName '"C:\Program Files\Portmaster\portmaster-core.exe" --log-dir=C:\ProgramData\Portmaster\logs' `
    -DisplayName "Portmaster Core" -StartupType Automatic
  sc.exe description PortmasterCore "Portmaster Application Firewall - Core Service"
  Start-Service PortmasterCore
  ```

* Проверено после запуска:

  | Что | Результат |
  |---|---|
  | Служба `PortmasterCore` | `Running`, ImagePath = `"C:\Program Files\Portmaster\portmaster-core.exe" --log-dir=C:\ProgramData\Portmaster\logs` |
  | Драйвер `PortmasterKext` | `Running`, версия 2.1.2.0 |
  | API | слушает `127.0.0.1:817` по **HTTP** (на 817 не TLS: schannel → `SEC_E_INVALID_TOKEN`, OpenSSL → `WRONG_VERSION_NUMBER`) |
  | `/ui/modules/portmaster/assets/i18n/ru.json` | 200, `application/json`, **1087** ключей на момент переноса (сейчас 1167), кириллица |
  | `/ui/modules/portmaster/assets/i18n/en.json` | 200, **1087** ключей на момент переноса (сейчас 1167) |
  | `/api/v1/config/options?lang=ru` | русские названия: `Автоматические Обновления ПО`, `DNS Серверы` — сборка ядра с русским `i18n` работает |
  | `portmaster.exe` (лог `RUST_LOG=debug`) | `main window page loaded: http://127.0.0.1:817/ui/modules/portmaster/`, websocket к ядру подключён |

* Грабли: `C:\ProgramData\Portmaster\config.json` нельзя записывать с BOM (`Out-File -Encoding UTF8` в PowerShell 5.1) — ядро не стартует; писать через `[IO.File]::WriteAllText($path, $json, [Text.UTF8Encoding]::new($false))`.
* Авторизация API привязана к пути процесса: запросы не из `C:\Program Files\Portmaster\` получают `401 ... not authorized` (для отладки — `core/devMode`, после проверки возвращать `false`).

## 8. Исключённые папки (доработка сверх апстрима)

Настройка `filter/excludePaths` — список путей. Категория «Расширенные», уровень экспертизы «Эксперт».

* Любой процесс, **запущенный из** указанной папки или любой её подпапки, полностью минует фильтр приватности: ядро не задаёт вопросов, ничего не блокирует, не туннелирует и сразу принимает соединения.
* DNS: пакеты, которые такой процесс отправляет сам (порт 53), не перенаправляются в резолвер Portmaster, а DNS-ответы по его соединениям не фильтруются. Важная оговорка: большинство программ резолвят имена через службу DNS-клиента Windows, и тогда запрос уходит от `svchost` — он обрабатывается обычными правилами, как и у всех остальных процессов. Это ограничение архитектуры, а не баг.
* Сопоставление идёт по пути исполняемого файла (`Process().Path`, если пусто — `MatchingPath`), а не по текущему каталогу. Поэтому `C:\Games\Tools\game.exe`, запущенный ярлыком с рабочего стола, тоже исключается.
* Решение видно в мониторе соединений и в логе: «process path is excluded from filtering» со ссылкой на ключ настройки — понятно, **почему** соединение не проверялось.
* Пути сравниваются без учёта регистра и с обязательным завершающим разделителем: `D:\Games\Tools` не «поглощает» `D:\Games\Tools2`.
* Принимаются только абсолютные пути и только существующие папки: относительный путь, голое имя папки, слишком длинный путь (больше 1024 символов), файл вместо папки или пропавшая папка отвергаются с ошибкой вида `validation of filter/excludePaths failed: entry #1 ("D:\Games"): path is not absolute`. Номер записи и само значение в префиксе `entry #N ("путь"):` есть у всех ошибок валидации, поэтому видно, какая именно строка списка не подошла.
* Корни дисков (`C:\`, `D:\`, а также UNC-корень `\\server\share`) запрещены дважды: в UI кнопка «Выбрать эту папку» в корне заблокирована и показывается подсказка, а ядро при любом другом способе сохранения отвечает `validation of filter/excludePaths failed: entry #1 ("C:\\"): filesystem roots cannot be excluded, please use a directory instead`. Список ограничен 64 папками (`too many folders: at most 64 folders may be excluded`).

| Слой | Файлы |
|---|---|
| Ядро | `service/firewall/filter-exclusions.go` (опция, валидация, `isExcludedProcessPath`, `isExcludedConnection`), `filter-exclusions_test.go`, вызовы в `packet_handler.go` и `dns.go`, регистрация в `module.go` |
| API | `base/api/endpoints_fs.go` — `GET /api/v1/fs/dirs?path=…` для выбора папки (`PermitAdmin`; пустой `path` — список дисков A:–Z:) |
| UI | `shared/config/dir-browser/*` (диалог выбора), кнопка «Обзор…» в `ordererd-list/item.html`, включение в `generic-setting.html` только для `filter/excludePaths` |
| Локализация | `folderExclusions.*` в словарях UI, `config."filter/excludePaths"` в словарях ядра |

Как включить: Настройки → «Исключённые папки» → «Добавить» → «Обзор…» (или вписать путь вручную) → «Выбрать эту папку» → сохранить. Перезапуск службы не нужен: список читается функцией `getExcludePaths()` при каждой проверке соединения; внутри она берёт готовый геттер из переменной `excludePathsGetter` (создаётся лениво, кэш — на время одного вызова), поэтому новое значение действует сразу для новых соединений.

Известные ограничения (сознательные, не баги):

* Сопоставление идёт по тому пути, который ядро получило от системы. Если драйвер отдаёт короткое имя 8.3 (`C:\PROGRA~1\…`) или путь через junction/симлинк, длинный путь из списка может не совпасть — сопоставление чисто строчное.
* Исключение действует на исходящие соединения процесса; входящие соединения к нему по-прежнему видны в мониторе.
* Диалог выбора папки отдаёт максимум 500 подпапок за раз (`truncated: true` в ответе API) и не показывает файлы, симлинки и junction-точки. Отбор идёт по первым 500 записям в том порядке, в котором их вернула файловая система, и только потом список сортируется по имени для показа — поэтому при усечении в окне не обязательно окажутся папки с началом алфавита.
* Ошибки чтения каталога приходят в диалог текстом от системы (например `cannot access path: Access is denied.`), то есть в русском интерфейсе остаются английскими — это диагностика, а не пользовательский текст.

* Если папка из списка пропала (удалили, отключили диск), ядро при старте не выбрасывает весь список: оно оставляет доступные папки, Missing-записи убирает, пишет в лог `filter: dropped N excluded folder(s) that are no longer available (...), M folder(s) are kept` и снимает уведомление о неверной настройке. Запись в конфиг делается только для ключа `filter/excludePaths` — остальные настройки не перезаписываются; если отвергнутое значение неизвестно, конфиг не трогается вообще.
* Пока папка недоступна и ремонт ещё не прошёл, сохранение любых настроек из UI перезаписало бы список значением по умолчанию, поэтому ремонт выполняется на старте, до первого сохранения.

Проверено на этой машине 01.12.2026:

| Что | Результат |
|---|---|
| `go test ./service/firewall` | ok (включая тесты сопоставления путей и валидации корней) |
| `curl.exe` из `C:\PMExclTest` | 3 строки в логе: `filter: bypassing filtering for excluded connection ROUTER\Low:C:\PMExclTest\curl.exe:25276 to example.com.` и `accepted: process path is excluded from filtering` |
| `curl.exe` из `C:\Windows\System32` в том же прогоне | 22 обычные строки, ни одного `excluded` |
| Диалог выбора папки | список дисков A:–F:, переход внутрь папки, ручной ввод пути, «Выбрать эту папку» записывает значение и сохраняет его (`excludePaths: ["C:\\PMExclTest"]` в `config.json`) |
| Большая папка в диалоге | `C:\Windows\WinSxS`: API вернул 500 каталогов и `truncated: true`, в диалоге появилась подсказка «Показаны только первые 500 папок — чтобы открыть другую, введите путь вручную.» |
| Корень диска | кнопка выбора заблокирована + подсказка «Целый диск исключить нельзя — откройте папку внутри него.»; при сохранении в обход UI ядро отвечает ошибкой валидации |
| Состояние после проверки | `config.json` возвращён к исходному (966 б, без BOM), `core/devMode` выключен, служба и драйвер `Running`, kext 2.1.2.0 |

## 9. Мультиязычность и канал обновлений (добавлено после переноса)

Раздел описывает то, что появилось уже после переноса `5393d7e` на `v2.2.9`. Цифры §3 и §5 относятся к состоянию на дату переноса: тогда в словаре было 872 ключа, а в `portmaster.zip` лежали только `en.json` и `ru.json`. Сейчас картина другая — словарей 22, ключей 1142, и zip любой свежей сборки содержит все 22 словаря плюс реестр `languages.json`.

### 9.1 Реестр языков, селектор и RTL

* Реестр — [assets/data/i18n/languages.json](../assets/data/i18n/languages.json), генерируется [scripts/gen-language-index.mjs](../scripts/gen-language-index.mjs) по факту наличия файла словаря: `code`, `nativeName`, `englishName`, `dir`, `coverage`. Каталог языков в коде — [scripts/languages.mjs](../scripts/languages.mjs) (плюс локаль Angular, локаль ng-zorro, категории плюрализации и `status`).
* Сейчас в реестре **22 языка** и **22 словаря**, ключей в `en.json` — **1167** (при переносе было 872, групп стало 28).
* Селектор `<app-language-selector>` стоит в шапке настроек и в навигации. Выбор запоминается в `localStorage['portmaster-language']`, иначе берётся язык браузера, иначе `en`; `document.documentElement.lang`/`dir` выставляются из реестра.
* Письмо справа налево — `ar` и `fa`: выставляется `dir="rtl"`, подключаются локали `ar_EG` / `fa_IR`, вёрстка зеркалится.
* Даты/числа и хелптексты фиксируются при старте, поэтому селектор показывает кнопку перезагрузки (↻), если язык применён не полностью (`LocaleService.needsReload`).

Покрытие на 02.12.2026 (`node scripts/verify-i18n.mjs`): 1167 ключей, у всех 22 языков 95–100%, ниже всех `de` (95%), `id`, `it`, `nl`, `sv` (96%); мёртвых ключей 157, расхождений плейсхолдеров и неиспользуемых ссылок нет. Хелптексты есть на всех 22 языках (меньше всего переведено в `de`, `it`, `nl` — 71%), имена и описания настроек ядра — тоже на всех 22 (79 ключей, у `nl` 4% английских имён, у `ru` 100%).

### 9.2 Опция `core/updateChannel` и наш канал

* Опция ядра `core/updateChannel` (категория `Updates`, уровень «Эксперт», применяется без перезапуска, по умолчанию `community`) с тремя значениями: `community` — релизы `CoreForgeLabs/Portmaster_RUS`; `official` — наш канал молчит (эндпоинты отвечают 400) и включается официальный апдейтер Safing, который затирает локализацию; `off` — проверки обновлений ПО выключены.
* Переключатель — Настройки → Обновления → «Канал обновлений»; тот же ключ можно задать в `%ProgramData%\Portmaster\config.json`.
* `community` заменяет только `portmaster.zip` и `portmaster-core.exe` (жёсткий белый список `service/updates/community/whitelist.go`), с бэкапом в `%ProgramData%\Portmaster\ru-backup\<версия>\` и откатом при сбое замены.
* Проверка и установка запускаются вручную из пункта «Проверить обновления» в меню навигации — диалог `desktop/angular/src/app/shared/community-updates/`: текущая и доступная версии, дата публикации, заметки к релизу, кнопки «Проверить» и «Установить» (установка требует `{"confirm": true}`).
* Тексты диалога и предупреждений о канале — новая группа ключей `updates.*` (21 ключ) в `assets/data/i18n/*.json`; имена и описания самой опции — в `base/i18n/translations/{en,ru}.json` (ключ `core/updateChannel`).
* Публикация релизов — [scripts/publish-release.ps1](../scripts/publish-release.ps1) (манифест `manifest-<версия>.json`, SHA-256, размеры), недельная синхронизация с апстримом — [scripts/sync-upstream.ps1](../scripts/sync-upstream.ps1) вместе с задачей Планировщика `\PortmasterRUS\SyncUpstream`; тег нашей сборки — `v<версия апстрима>-rN`.

Протокол канала, эндпоинты `GET /api/v1/updates/community`, `POST .../check`, `POST .../install`, коды ошибок и риски — [UPDATE-CHANNEL.md](UPDATE-CHANNEL.md).
