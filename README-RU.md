# Portmaster — русская локализация

Русский интерфейс [Portmaster](https://github.com/safing/portmaster) (приватный фаервол / privacy suite для Windows и Linux), собранный из официальных исходников. Это не отдельное приложение: репозиторий содержит форк апстрима с наложенной локализацией UI и ядра.

Актуальное состояние: 22 языка в реестре (12 с готовыми словарями), многоязычный UI перенесён на **upstream v2.2.9** (тег, коммит `ba00f816`). Исходный коммит локализации `5393d7e` был сделан на **v2.1.7** и перенесён на новую версию (см. [docs/UPDATE-2.2.9.md](docs/UPDATE-2.2.9.md)).

## Что переведено

| Слой | Файлы | Состояние |
|---|---|---|
| UI (Angular) | [assets/data/i18n/ru.json](assets/data/i18n/ru.json) | 1120 ключей, 27 групп; русский — 99%. Словари ещё 20 языков лежат рядом, см. [«Языки интерфейса»](#языки-интерфейса) |
| Контекстные подсказки (help texts) | [desktop/angular/src/i18n/helptexts.ru.yaml](desktop/angular/src/i18n/helptexts.ru.yaml) | отдельный YAML, подключается импортом |
| Имена/описания настроек ядра | [base/i18n/translations/ru.json](base/i18n/translations/ru.json) | 77 опций (в английском словаре 59 — остальные на английском и так) |
| Настройки фильтра | [service/firewall/config.go](service/firewall/config.go) | русский текст жёстко вписан в код (см. «Ограничения») |

## Языки интерфейса

Интерфейс переключается между языками без пересборки и без правок кода: список языков — это сгенерированный реестр, а словари — обычные JSON в [assets/data/i18n/](assets/data/i18n/). Селектор языка — в шапке страницы настроек (и в навигации).

| Код | Язык | Покрытие |
|---|---|---|
| `ru` | Русский | 99% |
| `en` | English | 100% (эталон) |
| `uk` | Українська | 99% |
| `fr` | Français | 98% |
| `es` | Español | 98% |
| `pt-BR` | Português (Brasil) | 98% |
| `tr` | Türkçe | 98% |
| `pl` | Polski | 97% |
| `it` | Italiano | 96% |
| `de` | Deutsch | 95% |
| `zh-CN` | 简体中文 | 54% (допереводится) |
| `ja` | 日本語 | 6% (допереводится) |

Ещё в реестре заведены `nl`, `sv`, `ro`, `cs`, `ko`, `id`, `vi`, `hi`, `ar`, `fa` — они появляются в селекторе по мере готовности словаря (`ar`/`fa` — письмо справа налево).

* Выбор сохраняется в `localStorage['portmaster-language']`, иначе берётся язык браузера, иначе английский.
* Строки переключаются мгновенно; даты/числа и хелптексты фиксируются при старте, поэтому селектор показывает кнопку перезагрузки (↻), если язык применён не полностью.
* Добавить язык = добавить запись в [scripts/languages.mjs](scripts/languages.mjs) и словарь; реестр [assets/data/i18n/languages.json](assets/data/i18n/languages.json) и список в селекторе пересобираются автоматически.
* Как всё устроено, как переводить и как проверять — [docs/I18N.md](docs/I18N.md).

Перевод покрывает: дашборд, монитор соединений (список, строки, поиск, диалог деталей), настройки и профили, правила, DNS, SPN, уведомления и промпты, мастер первого запуска, диалоги, экран выхода, split tunnel.

## Исключённые папки (своя функция)

Помимо перевода в этой сборке есть доработка, которой нет в апстриме: **исключённые папки**.

Настройки → «Исключённые папки» → «Добавить» → «Обзор…» (или вписать путь руками) → «Выбрать эту папку».

* Любой `.exe`, запущенный из этой папки или любой её подпапки, полностью обходит фильтр: без запросов, без блокировок, без туннелирования и без фильтрации DNS-ответов. DNS-пакеты, которые процесс шлёт сам, в резолвер Portmaster не перенаправляются; если же имя резолвит служба DNS-клиента Windows, запрос уходит от `svchost` и обрабатывается обычными правилами.
* Матчинг по пути исполняемого файла, а не по текущему каталогу — ярлык с рабочего стола тоже сработает.
* Корни дисков (`C:\`, `\\server\share`) и относительные пути исключить нельзя: и UI, и ядро это отвергают.
* Диалог показывает не больше 500 подпапок за раз (у `C:\Windows\WinSxS` их тысячи) — тогда он подсказывает, что путь можно вписать руками.
* Причина обхода видна в мониторе соединений: `process path is excluded from filtering`.
* Изменения применяются на лету: список перечитывается при каждой проверке соединения, перезапуск службы не нужен.

Реализация: `service/firewall/filter-exclusions.go` (ядро), `base/api/endpoints_fs.go` (листинг каталогов для диалога), `desktop/angular/src/app/shared/config/dir-browser/` (сам диалог). Подробности и протокол проверки — в [docs/UPDATE-2.2.9.md](docs/UPDATE-2.2.9.md#8-исключённые-папки-доработка-сверх-апстрима).

## Архитектура

### UI (Angular 16 + ngx-translate)

* Словари: [assets/data/i18n/](assets/data/i18n/) — по файлу на язык (`en.json` — эталон, 1120 ключей, 27 групп; вложенные ключи вида `common.save`, `monitor.splitTunnel`).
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
| `scripts/verify-i18n.mjs` | сверка `en.json` и `ru.json`: пропущенные/лишние ключи, пустые значения, несовпадение `{{placeholder}}`, ключи, которые код использует, но словарь не содержит |
| `scripts/merge-i18n-frags.mjs` | слияние фрагментов `i18n-frag-*.json` в оба словаря; английские значения апстрима никогда не перезаписываются |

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
6. Быстрая проверка без UI: `curl http://127.0.0.1:817/ui/modules/portmaster/assets/i18n/ru.json` — API слушает **HTTP** (не HTTPS) и должен вернуть JSON с 1120 ключами; `.../assets/i18n/languages.json` — реестр языков (если вместо JSON пришёл `index.html`, значит zip собран с обратными слэшами).

Откат: вернуть оба файла из бэкапа, снятого до замены (оригиналы всегда можно взять из установщика 2.2.9).

## Ограничения

* **Автообновление Portmaster перезапишет файлы** — `portmaster.zip` и `portmaster-core.exe`. Держите автообновление выключенным (`core.automaticUpdates` в `C:\ProgramData\Portmaster\config.json`).
* **Каждое обновление апстрима требует повторного переноса**: локализация — это правки шаблонов и сервисов, они конфликтуют с новыми версиями (в 2.2.9 из 77 затронутых файлов апстрим изменил 12, конфликтов было 5).
* **Словарь ядра влияет только на `config/options`**: Angular-UI не обращается к этому эндпоинту, имена и описания настроек в UI приходят из БД (`config:<key>`), где они формируются из кода. Поэтому реально по-русски в UI видны настройки `filter/*` — там перевод вписан прямо в [service/firewall/config.go](service/firewall/config.go). Это архитектурное ограничение текущей реализации, а не забытый перевод.
* Русский UI не заменяет официальные подписи: `portmaster.exe` и драйвер остаются подписанными Safing/Microsoft, а `portmaster.zip` и `portmaster-core.exe` приложение не проверяет по подписи.
* Часть строк намеренно остаётся английской: технические значения (IP, PID, ASN, ms, Mbit/s), бренды (Portmaster, SPN, Tor), горячие клавиши, имена полей API.
* Хелптексты (всплывающие подсказки) переведены только на русский; для остальных языков показываются английские.
* Из-за 23 локалей Angular стартовый бандл вырос до ~4,9 МБ — сборка печатает предупреждение о бюджете (`maximumWarning: 4mb`), это не ошибка.

## Версии

| Версия Portmaster | Дата | Что с локализацией |
|---|---|---|
| 2.1.7 | тег 09.12.2025, релиз 17.12.2025 | первая локализация, коммит `5393d7e` (09.03.2026) |
| 2.2.9 | тег и релиз 11.11.2026 | текущая: локализация перенесена 01.12.2026 (см. [docs/UPDATE-2.2.9.md](docs/UPDATE-2.2.9.md)) |

## Лицензия

Исходный код Portmaster распространяется под **GPL-3.0** — см. [LICENSE](LICENSE); изменения локализации распространяются под той же лицензией. Portmaster® — торговая марка Safing; проект не связан с Safing и не является официальной локализацией.
