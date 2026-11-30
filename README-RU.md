# Portmaster — русская локализация

Русский интерфейс [Portmaster](https://github.com/safing/portmaster) (приватный фаервол / privacy suite для Windows и Linux), собранный из официальных исходников. Это не отдельное приложение: репозиторий содержит форк апстрима с наложенной локализацией UI и ядра.

Актуальное состояние: локализация перенесена на **upstream v2.2.9** (тег, коммит `ba00f816`). Исходный коммит локализации `5393d7e` был сделан на **v2.1.7** и перенесён на новую версию (см. [docs/UPDATE-2.2.9.md](docs/UPDATE-2.2.9.md)).

## Что переведено

| Слой | Файлы | Состояние |
|---|---|---|
| UI (Angular) | [assets/data/i18n/ru.json](assets/data/i18n/ru.json) | 872 ключа, 21 группа; все ключи английского словаря имеют русский перевод (0 пропусков) |
| Контекстные подсказки (help texts) | [desktop/angular/src/i18n/helptexts.ru.yaml](desktop/angular/src/i18n/helptexts.ru.yaml) | отдельный YAML, подключается импортом |
| Имена/описания настроек ядра | [base/i18n/translations/ru.json](base/i18n/translations/ru.json) | 77 опций (в английском словаре 59 — остальные на английском и так) |
| Настройки фильтра | [service/firewall/config.go](service/firewall/config.go) | русский текст жёстко вписан в код (см. «Ограничения») |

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

* Словари: [assets/data/i18n/en.json](assets/data/i18n/en.json) и [assets/data/i18n/ru.json](assets/data/i18n/ru.json), вложенные ключи вида `common.save`, `monitor.splitTunnel`.
* Загрузчик — `TranslateHttpLoader` в [app.module.ts](desktop/angular/src/app/app.module.ts), префикс `./assets/i18n/`, суффикс `.json`. В собранном UI это пути `assets/i18n/en.json` и `assets/i18n/ru.json` внутри `portmaster.zip`.
* Выбор языка — [locale.service.ts](desktop/angular/src/app/services/locale.service.ts): сохраняет выбор в `localStorage` под ключом `portmaster-language`, иначе берёт язык браузера, иначе `en`; поддерживаются `en` и `ru`; выставляет `document.documentElement.lang`.
* Переключатель — [language-selector.component.ts](desktop/angular/src/app/shared/language-selector/language-selector.component.ts) (`<app-language-selector>` в [navigation.html](desktop/angular/src/app/layout/navigation/navigation.html)).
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
# из desktop/angular
npm install
npm run build-libs                       # @safing/ui и @safing/portmaster-api
node node_modules/@angular/cli/bin/ng.js build --configuration production --base-href /ui/modules/portmaster/
# упаковать содержимое dist в zip (zip-корень = содержимое dist), добавив assets/i18n/{en,ru}.json
```

Результат — `portmaster.zip` (~1,96 МБ, 1164 записи: 1162 файла официальной сборки 2.2.9 + два словаря).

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
6. Быстрая проверка без UI: `curl http://127.0.0.1:817/ui/modules/portmaster/assets/i18n/ru.json` — API слушает **HTTP** (не HTTPS) и должен вернуть JSON с 872 ключами.

Откат: вернуть оба файла из бэкапа, снятого до замены (оригиналы всегда можно взять из установщика 2.2.9).

## Ограничения

* **Автообновление Portmaster перезапишет файлы** — `portmaster.zip` и `portmaster-core.exe`. Держите автообновление выключенным (`core.automaticUpdates` в `C:\ProgramData\Portmaster\config.json`).
* **Каждое обновление апстрима требует повторного переноса**: локализация — это правки шаблонов и сервисов, они конфликтуют с новыми версиями (в 2.2.9 из 77 затронутых файлов апстрим изменил 12, конфликтов было 5).
* **Словарь ядра влияет только на `config/options`**: Angular-UI не обращается к этому эндпоинту, имена и описания настроек в UI приходят из БД (`config:<key>`), где они формируются из кода. Поэтому реально по-русски в UI видны настройки `filter/*` — там перевод вписан прямо в [service/firewall/config.go](service/firewall/config.go). Это архитектурное ограничение текущей реализации, а не забытый перевод.
* Русский UI не заменяет официальные подписи: `portmaster.exe` и драйвер остаются подписанными Safing/Microsoft, а `portmaster.zip` и `portmaster-core.exe` приложение не проверяет по подписи.
* Часть строк намеренно остаётся английской: технические значения (IP, PID, ASN, ms, Mbit/s), бренды (Portmaster, SPN, Tor), горячие клавиши, имена полей API.

## Версии

| Версия Portmaster | Дата | Что с локализацией |
|---|---|---|
| 2.1.7 | тег 09.12.2025, релиз 17.12.2025 | первая локализация, коммит `5393d7e` (09.03.2026) |
| 2.2.9 | тег и релиз 11.11.2026 | текущая: локализация перенесена 01.12.2026 (см. [docs/UPDATE-2.2.9.md](docs/UPDATE-2.2.9.md)) |

## Лицензия

Исходный код Portmaster распространяется под **GPL-3.0** — см. [LICENSE](LICENSE); изменения локализации распространяются под той же лицензией. Portmaster® — торговая марка Safing; проект не связан с Safing и не является официальной локализацией.
