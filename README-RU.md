# Portmaster — русская локализация

Русский интерфейс [Portmaster](https://github.com/safing/portmaster) (приватный фаервол / privacy suite для Windows и Linux), собранный из официальных исходников. Это не отдельное приложение: репозиторий содержит форк апстрима с наложенной локализацией UI и ядра.

Актуальное состояние: 22 языка в реестре, у каждого есть словарь, многоязычный UI перенесён на **upstream v2.2.9** (тег, коммит `ba00f816`). Исходный коммит локализации `5393d7e` был сделан на **v2.1.7** и перенесён на новую версию (см. [docs/UPDATE-2.2.9.md](docs/UPDATE-2.2.9.md)).

## Что переведено

| Слой | Файлы | Состояние |
|---|---|---|
| UI (Angular) | [assets/data/i18n/ru.json](assets/data/i18n/ru.json) | 1158 ключа, 28 групп; русский — 99%. Словари остальных 21 языка лежат рядом, см. [«Языки интерфейса»](#языки-интерфейса) |
| Контекстные подсказки (help texts) | [desktop/angular/src/i18n/helptexts.ru.yaml](desktop/angular/src/i18n/helptexts.ru.yaml) | отдельный YAML, подключается импортом |
| Имена/описания настроек ядра | [base/i18n/translations/ru.json](base/i18n/translations/ru.json) | 79 опций: имена и описания переведены для всех 79 (включая `core/updateChannel`), категории — 65 записей (15 категорий) |
| Настройки фильтра | [service/firewall/config.go](service/firewall/config.go) | русский текст жёстко вписан в код (см. «Ограничения») |

## Языки интерфейса

Интерфейс переключается между языками без пересборки и без правок кода: список языков — это сгенерированный реестр [assets/data/i18n/languages.json](assets/data/i18n/languages.json), а словари — обычные JSON в [assets/data/i18n/](assets/data/i18n/). Селектор языка — в шапке страницы настроек (и в навигации).

В реестре **22 языка**, у каждого есть словарь. Покрытие ниже посчитано [scripts/verify-i18n.mjs](scripts/verify-i18n.mjs) от **1158 ключей** `en.json` (снимок на 01.12.2026):

| Код | Язык | Направление | Покрытие |
|---|---|---|---|
| `en` | English | ltr | 100% (эталон) |
| `ru` | Русский | ltr | 99% |
| `uk` | Українська | ltr | 99% |
| `de` | Deutsch | ltr | 95% |
| `fr` | Français | ltr | 98% |
| `es` | Español | ltr | 98% |
| `pt-BR` | Português (Brasil) | ltr | 98% |
| `it` | Italiano | ltr | 96% |
| `pl` | Polski | ltr | 97% |
| `cs` | Čeština | ltr | 98% |
| `nl` | Nederlands | ltr | 95% |
| `sv` | Svenska | ltr | 96% |
| `ro` | Română | ltr | 97% |
| `tr` | Türkçe | ltr | 99% |
| `zh-CN` | 简体中文 | ltr | 99% |
| `ja` | 日本語 | ltr | 98% |
| `ko` | 한국어 | ltr | 98% |
| `id` | Bahasa Indonesia | ltr | 96% |
| `vi` | Tiếng Việt | ltr | 98% |
| `hi` | हिन्दी | ltr | 100% |
| `ar` | العربية | **rtl** | 98% |
| `fa` | فارسی | **rtl** | 98% |

* `ar` и `fa` — языки с письмом **справа налево**: для них выставляется `document.documentElement.dir = 'rtl'` и подключаются локали `ar_EG` / `fa_IR`, вёрстка зеркалится, даты и числа идут в своей локали.
* Выбор запоминается в `localStorage['portmaster-language']`, иначе берётся язык браузера, иначе английский.
* Строки переключаются мгновенно; даты/числа и хелптексты фиксируются при старте, поэтому селектор показывает кнопку перезагрузки (↻), если язык применён не полностью.
* Добавить язык = добавить запись в [scripts/languages.mjs](scripts/languages.mjs) и словарь; реестр [assets/data/i18n/languages.json](assets/data/i18n/languages.json) и список в селекторе пересобираются автоматически.
* Как всё устроено, как переводить и как проверять — [docs/I18N.md](docs/I18N.md).

Перевод покрывает: дашборд, монитор соединений (список, строки, поиск, диалог деталей), настройки и профили, правила, DNS, SPN, уведомления и промпты, мастер первого запуска, диалоги, экран выхода, split tunnel.

## Канал обновлений сообщества

Официальный апдейтер Portmaster работает по подписанному индексу Safing и при обновлении удаляет всё, чего в индексе нет. Для форка это означает: `portmaster.zip` (локализованный UI) и `portmaster-core.exe` (ядро форка) заменяются апстримными сборками, и локализация вместе с исключёнными папками исчезает. Поэтому в сборке есть собственный канал обновлений.

**Где переключатель:** Настройки → Обновления → «Канал обновлений» — это опция ядра `core/updateChannel` (категория `Updates`, уровень «Эксперт», применяется без перезапуска, значение по умолчанию — `community`). То же самое можно задать в `%ProgramData%\Portmaster\config.json` (без BOM):

```json
{ "core": { "updateChannel": "community" } }
```

| Значение | Поведение |
|---|---|
| `community` (по умолчанию) | Работает наш канал: релизы репозитория `CoreForgeLabs/Portmaster_RUS`, официальный апдейтер бинарников выключен. |
| `official` | Наш канал молчит (эндпоинты отвечают 400), включается официальный апдейтер Safing — при первом же обновлении он затирает локализацию. |
| `off` | Проверки обновлений ПО выключены полностью; обновления данных Intel настраиваются отдельно (`core/automaticIntelUpdates`). |

**Что делает `community`:**

* проверяет релизы нашего репозитория: `GET https://api.github.com/repos/CoreForgeLabs/Portmaster_RUS/releases/latest`, тег разбирается строгим шаблоном `v<версия>[-rN]`, версия сравнивается сначала semver, потом русской ревизией — `2.2.9-r3` новее, чем `2.2.9-r2`, и обе новее, чем `2.2.9`;
* сверяет манифест релиза `manifest-<версия>.json`: совпадение версии с тегом, корректный SHA-256 (64 hex), только `https`-URL из белого списка хостов GitHub, лимиты на размеры и время;
* устанавливает с бэкапом: скачивание в `<файл>.ru-update` рядом с целевым файлом, проверка размера и SHA-256, бэкап текущих файлов, атомарная замена через rename и откат уже заменённых файлов при сбое;
* заменяет **только два файла** — `portmaster.zip` и `portmaster-core.exe` (жёсткий белый список); `portmaster.exe`, `assets.zip`, `portmaster-kext.sys`, `uninstall.exe` и любые другие файлы не трогаются;
* после установки ядро само перезапускается (через ~2 секунды), GUI переподключается; UAC не нужен — установку выполняет служба `LocalSystem`.

**Как запустить:** пункт «Проверить обновления» в меню навигации открывает диалог канала: текущая и доступная версии, дата публикации, заметки к релизу, кнопки «Проверить» и «Установить». Установка требует подтверждения (`{"confirm": true}`), случайно она не запустится. Автоматической проверки по расписанию на нашем канале пока нет — обновление инициируется вручную.

**Бэкапы:** `%ProgramData%\Portmaster\ru-backup\<версия>\` — `portmaster.zip` и `portmaster-core.exe` той версии, которую заменяли (например `2.2.9-r2`). Каталог накапливается, старые версии сами не удаляются; откат ручной — скопировать файлы назад при остановленной службе `PortmasterCore`.

Полное описание — протокол, эндпоинты `GET /api/v1/updates/community`, `POST .../check`, `POST .../install`, коды ошибок и риски — в [docs/UPDATE-CHANNEL.md](docs/UPDATE-CHANNEL.md). Код: `service/updates/community/`, `service/core/community_api.go`, `service/core/update_config.go`; UI — [desktop/angular/src/app/shared/community-updates/](desktop/angular/src/app/shared/community-updates/).

## Исключённые папки (своя функция)

Помимо перевода в этой сборке есть доработка, которой нет в апстриме: **исключённые папки**.

Настройки → «Исключённые папки» → «Добавить» → «Обзор…» (или вписать путь руками) → «Выбрать эту папку».

Три быстрых способа добавить папку, не заходя в настройки:

* кнопка **«Добавить папку в исключения»** в шапке списка приложений (Обзор) — открывает тот же диалог с выбором папки;
* пункт меню профиля приложения (*⋮* у приложения) — папка приложения подставляется автоматически;
* тот же пункт в запросе доступа к сети, рядом с «Разрешить приложение» — путь берётся из расположения программы.

В диалоге видно уже исключённые папки, их можно удалить (с подтверждением), есть переход в настройки. Корень диска исключить нельзя — UI показывает пояснение и не даёт сохранить.

* Любой `.exe`, запущенный из этой папки или любой её подпапки, полностью обходит фильтр: без запросов, без блокировок, без туннелирования и без фильтрации DNS-ответов. DNS-пакеты, которые процесс шлёт сам, в резолвер Portmaster не перенаправляются; если же имя резолвит служба DNS-клиента Windows, запрос уходит от `svchost` и обрабатывается обычными правилами.
* Матчинг по пути исполняемого файла, а не по текущему каталогу — ярлык с рабочего стола тоже сработает.
* Корни дисков (`C:\`, `\\server\share`) и относительные пути исключить нельзя: и UI, и ядро это отвергают.
* Диалог показывает не больше 500 подпапок за раз (у `C:\Windows\WinSxS` их тысячи) — тогда он подсказывает, что путь можно вписать руками.
* Причина обхода видна в мониторе соединений: `process path is excluded from filtering`.
* Изменения применяются на лету: список перечитывается при каждой проверке соединения, перезапуск службы не нужен.

Реализация: `service/firewall/filter-exclusions.go` (ядро), `base/api/endpoints_fs.go` (листинг каталогов для диалога), `desktop/angular/src/app/shared/config/dir-browser/` (сам диалог). Подробности и протокол проверки — в [docs/UPDATE-2.2.9.md](docs/UPDATE-2.2.9.md#8-исключённые-папки-доработка-сверх-апстрима).

## Архитектура

### UI (Angular 16 + ngx-translate)

* Словари: [assets/data/i18n/](assets/data/i18n/) — по файлу на язык (`en.json` — эталон, 1158 ключа, 28 групп; вложенные ключи вида `common.save`, `monitor.splitTunnel`).
* Загрузчик — `TranslateHttpLoader` в [app.module.ts](desktop/angular/src/app/app.module.ts), префикс `./assets/i18n/`, суффикс `.json`. В собранном UI это пути `assets/i18n/<код>.json` внутри `portmaster.zip` плюс `assets/i18n/languages.json` — реестр языков, который генерирует `scripts/gen-language-index.mjs` при сборке.
* Выбор языка — [locale.service.ts](desktop/angular/src/app/services/locale.service.ts): читает реестр, сохраняет выбор в `localStorage` под ключом `portmaster-language`, иначе берёт язык браузера, иначе `en`; выставляет `document.documentElement.lang` и `dir` для языков справа налево.
* Локали Angular (даты, числа) — [angular-locales.ts](desktop/angular/src/app/shared/i18n/angular-locales.ts): 23 статических импорта, выбор по коду языка.
* Переключатель — [language-selector.component.ts](desktop/angular/src/app/shared/language-selector/language-selector.component.ts) (`<app-language-selector>` в шапке [settings.html](desktop/angular/src/app/pages/settings/settings.html) и в [navigation.html](desktop/angular/src/app/layout/navigation/navigation.html)).
* Help texts — [localized-helptexts.service.ts](desktop/angular/src/app/services/localized-helptexts.service.ts): оба YAML импортируются в бандл, нужный выбирается по текущему языку.
* Отдельное окно `/prompt` ([main.ts](desktop/angular/src/main.ts)) поднимает собственный bootstrap с `TranslateModule` и той же логикой выбора языка.
* Шаблоны используют пайп: `{{ 'group.key' | translate }}`, для атрибутов — `[placeholder]="'group.key' | translate"`, `[label]`, `[sfng-tooltip]`.

### Ядро (Go)

* [base/i18n/i18n.go](base/i18n/i18n.go) — `go:embed translations/*.json`, функции `T`, `GetConfigName`, `GetConfigDescription`, `GetConfigCategory`.
* [base/api/endpoints_config.go](base/api/endpoints_config.go) — эндпоинт `config/options`, параметр `?lang=ru`; `registerConfigEndpoints()` вызывается из `api.prep()`.
* [base/i18n/translations/ru.json](base/i18n/translations/ru.json) — 77 записей: `name`, `description`, `category`.

## Сборка

Кратко (подробности и типичные ошибки — [docs/BUILD.md](docs/BUILD.md)):

```powershell
# одной командой из корня репозитория (библиотеки + ng build + zip + go build):
powershell -ExecutionPolicy Bypass -File scripts\build-all.ps1
# только UI, пропустив сборку библиотек и ядра:
powershell -ExecutionPolicy Bypass -File scripts\build-all.ps1 -SkipLibs -SkipCore
```

Результат — `work\portmaster-ru-2.2.9.zip` (~1,37 МБ: 8 файлов сборки — `main`, `vendor`, `styles`, `scripts`, `polyfills`, `runtime`, `index`, `3rdpartylicenses` — плюс словари `assets/i18n/*.json` и реестр `languages.json`). Старые ленивые чанки в архив попадать не должны.

Ядро:

```powershell
go build ./cmds/portmaster-core        # из корня репозитория
```

## Скрипты сборки и развёртывания

Всё лежит в `scripts/`, запускать из корня репозитория; `.ps1` записаны с BOM (иначе PowerShell 5.1 читает их как cp1251 и падает на кириллице).

| Скрипт | Что делает |
|---|---|
| `scripts/build-all.ps1` | полная сборка: библиотеки `@safing/ui` и `@safing/portmaster-api`, `ng build`, упаковка `portmaster.zip`, `go build` ядра. Флаги: `-SkipLibs`, `-SkipUi`, `-SkipCore`, `-OutDir` |
| `scripts/pack-ui.ps1` | упаковка `desktop/angular/dist` в zip с **прямыми** слэшами (иначе Go-сервер не найдёт `assets/i18n/ru.json` и русский UI молча откатится на английский); падает, если в архиве есть путь с `\` |
| `scripts/deploy.ps1` | остановка службы, бэкап и замена `portmaster.zip` / `portmaster-core.exe` в `C:\Program Files\Portmaster`, проверка SHA-256, запуск службы, ожидание API на 817 |
| `scripts/test-folder-exclusions.ps1` | сквозной тест исключённых папок: копирует `curl.exe` в тестовую папку, включает debug-лог, гоняет два запроса (из тестовой папки и из `System32`), ищет в логе `excluded`, возвращает конфиг назад |
| `scripts/verify-i18n.mjs` | отчёт по всем 22 языкам: покрытие, пропущенные/лишние ключи, пустые значения, несовпадение `{{placeholder}}`, ключи, которые код использует, но словарь не содержит, мёртвые ключи, паритет хелптекстов. Всегда выходит с кодом 0 — для гейта есть `verify-i18n-gate.mjs` |
| `scripts/merge-i18n-frags.mjs` | слияние фрагментов `i18n-frag-*.json` в оба словаря; английские значения апстрима никогда не перезаписываются |
| `scripts/sync-upstream.ps1` | недельная синхронизация с апстримом: узнаёт новый релизный тег `safing/portmaster`, мержит его в ветку `sync/<tag>`, досоздаёт отсутствующие ключи (`i18n-discover.mjs` → `merge-i18n-frags.mjs`), прогоняет гейт i18n, `gofmt`, `go build`, `go test` и `ng build`, собирает артефакты, ставит тег нашей сборки `v<версия апстрима>-rN` и публикует релиз. Коды возврата: 0 — успех, 2 — нового тега нет, 10 — конфликт слияния (отчёт в `work\logs\conflict-<tag>.md`), 11–15 — сбои git/проверок/сборки/блокировки/публикации. Службы, драйверы и `Program Files` не трогает |
| `scripts/publish-release.ps1` | публикация сборки как GitHub Release через REST API: считает SHA-256 и размеры артефактов, создаёт (или обновляет) релиз с тегом, загружает ассеты и манифест `manifest-<версия>.json`. Токен берётся из `-Token`, `PORTMASTER_RU_GH_TOKEN`, `GITHUB_TOKEN`, DPAPI-файла или `gh auth token`. Администратор и UAC не нужны |
| `scripts/install-task.ps1` (+ `scripts/task-scheduler.xml`) | регистрирует еженедельную задачу `\PortmasterRUS\SyncUpstream` в Планировщике Windows (в пространстве пользователя, без UAC): пропущенный запуск догоняется, прогон при входе с задержкой 10 минут, второй экземпляр не запускается, лимит 2 часа, один повтор через 15 минут, на батарее не откладывается. Флаги: `-Time`, `-Day`, `-RunNow`, `-Unregister`, `-WhatIf` |
| `scripts/gen-language-index.mjs` | собирает реестр [assets/data/i18n/languages.json](assets/data/i18n/languages.json) по факту наличия словаря: код, самоназвание, английское название, направление, покрытие. Вызывается из `build-all.ps1` |
| `scripts/languages.mjs` | каталог языков — единственное место, где заводится язык: `code`, `nativeName`, `englishName`, `dir`, локаль Angular, локаль ng-zorro, категории плюрализации, `status` |
| `scripts/i18n-apply-chunk.mjs` | применяет кусок перевода (`work/translation/<код>/*.json`) к словарю языка: отказывается от ключей, которых нет в `en.json`, расставляет их в том же порядке и печатает покрытие; с `--dry` только проверяет |
| `scripts/i18n-discover.mjs` | ищет новые английские строки в diff'е между тегами апстрима (в апстриме i18n нет, «новые ключи» можно только вычислить) и генерирует фрагменты `i18n-frag-auto-*.json` для `merge-i18n-frags.mjs` |
| `scripts/verify-i18n-gate.mjs` | обёртка над `verify-i18n.mjs` с кодами возврата для сборки и CI: 0 — ок, 1 — есть нарушения, 2 — проверку не удалось выполнить; `--max-identical` задаёт порог совпавших с английским значений |

Пример: `powershell -ExecutionPolicy Bypass -File scripts\build-all.ps1 -SkipLibs -SkipCore` — пересобрать только UI (54 с) и получить `work\portmaster-ru-2.2.9.zip`.

## Установка

1. Обновить Portmaster до **2.2.9** официальным установщиком (`Portmaster_2.2.9_x64-setup.exe /S`) и убедиться, что драйвер стал `2.1.2.0`.
2. Остановить службы `PortmasterCore`/`PortmasterKext`, закрыть `portmaster.exe`.
3. В `C:\Program Files\Portmaster\` заменить:
   * `portmaster.zip` — на собранный русский UI;
   * `portmaster-core.exe` — на собранный из этого репозитория.
   Остальные файлы (`portmaster.exe`, `assets.zip`, `portmaster-kext.sys`) не трогать: `portmaster.exe` только открывает `http://127.0.0.1:817`, UI берётся из zip, а `assets.zip` в 2.2.9 идентичен 2.1.7.
4. Проверить, что установщик создал службу: `sc.exe query PortmasterCore`. Если её нет (в 2.2.9 воспроизвелось: установщик вернул код 2 и POSTINSTALL-хук не отработал), создать вручную:

   ```powershell
   New-Service -Name PortmasterCore `
     -BinaryPathName '"C:\Program Files\Portmaster\portmaster-core.exe" --log-dir=C:\ProgramData\Portmaster\logs' `
     -DisplayName "Portmaster Core" -StartupType Automatic
   Start-Service PortmasterCore
   ```

5. Запустить Portmaster и проверить язык (переключатель в навигации, выбор сохраняется в `localStorage`).
6. Быстрая проверка без UI: `curl http://127.0.0.1:817/ui/modules/portmaster/assets/i18n/ru.json` — API слушает **HTTP** (не HTTPS) и должен вернуть JSON с 1158 ключами; `.../assets/i18n/languages.json` — реестр языков (если вместо JSON пришёл `index.html`, значит zip собран с обратными слэшами).

7. Дальше версии можно не собирать руками: еженедельная задача `\PortmasterRUS\SyncUpstream` (регистрируется `powershell -ExecutionPolicy Bypass -File scripts\install-task.ps1`, проверка — с `-WhatIf`) сама проверяет новый тег апстрима, собирает и публикует нашу сборку с тегом `v<версия апстрима>-rN` в нашем репозитории. Приложение забирает её через канал `community` — кнопкой «Проверить обновления» в меню навигации (автопроверки по расписанию на нашем канале пока нет), с бэкапом в `%ProgramData%\Portmaster\ru-backup\<версия>\`.

Откат: вернуть оба файла из бэкапа, снятого до замены (оригиналы всегда можно взять из установщика 2.2.9).

## Ограничения

* **Официальный апдейтер по-прежнему затирает локализацию.** На канале `official` (или если вернуть апстримный апдейтер) `portmaster.zip` и `portmaster-core.exe` заменяются апстримными сборками, а всё, чего нет в его подписанном индексе, удаляется. Поэтому по умолчанию включён наш канал `core/updateChannel = community`, а полностью выключить проверки обновлений ПО можно значением `off` (см. [«Канал обновлений сообщества»](#канал-обновлений-сообщества)).
* **Манифест нашего релиза подписью не защищён.** Цепочка доверия — TLS до GitHub плюс SHA-256 из манифеста, который приходит по тому же TLS; подписи (как ed25519-индекс у Safing) нет. Компрометация аккаунта или релиза означает произвольный код в `portmaster-core.exe`, который служба запустит как `LocalSystem`. Проверка совместимости по `requires`/`upstream` тоже не автоматизирована — на них пока смотрит человек.
* **Периодической проверки на нашем канале нет:** обновление инициируется вручную, кнопкой «Проверить обновления». Откат тоже ручной — копированием файлов из `%ProgramData%\Portmaster\ru-backup\<версия>\` при остановленной службе.
* **Каждое обновление апстрима требует повторного переноса**: локализация — это правки шаблонов и сервисов, они конфликтуют с новыми версиями (в 2.2.9 из 77 затронутых файлов апстрим изменил 12, конфликтов было 5).
* **Словарь ядра влияет только на `config/options`**: Angular-UI не обращается к этому эндпоинту, имена и описания настроек в UI приходят из БД (`config:<key>`), где они формируются из кода. Поэтому реально по-русски в UI видны настройки `filter/*` — там перевод вписан прямо в [service/firewall/config.go](service/firewall/config.go). Это архитектурное ограничение текущей реализации, а не забытый перевод.
* Русский UI не заменяет официальные подписи: `portmaster.exe` и драйвер остаются подписанными Safing/Microsoft, а `portmaster.zip` и `portmaster-core.exe` приложение не проверяет по подписи.
* Часть строк намеренно остаётся английской: технические значения (IP, PID, ASN, ms, Mbit/s), бренды (Portmaster, SPN, Tor), горячие клавиши, имена полей API.
* Хелптексты (всплывающие подсказки) переведены только на русский (`helptexts.yaml` — английский, `helptexts.ru.yaml` — русский); для остальных 21 языка показываются английские. Имена и описания настроек ядра в `base/i18n/translations/` тоже есть только для `ru`.
* Из-за 23 локалей Angular стартовый бандл вырос до ~4,9 МБ — сборка печатает предупреждение о бюджете (`maximumWarning: 4mb`), это не ошибка.

## Версии

| Версия Portmaster | Дата | Что с локализацией |
|---|---|---|
| 2.1.7 | тег 09.12.2025, релиз 17.12.2025 | первая локализация, коммит `5393d7e` (09.03.2026) |
| 2.2.9 | тег и релиз 11.11.2026 | текущая: локализация перенесена 01.12.2026 (см. [docs/UPDATE-2.2.9.md](docs/UPDATE-2.2.9.md)) |

## Лицензия

Исходный код Portmaster распространяется под **GPL-3.0** — см. [LICENSE](LICENSE); изменения локализации распространяются под той же лицензией. Portmaster® — торговая марка Safing; проект не связан с Safing и не является официальной локализацией.
