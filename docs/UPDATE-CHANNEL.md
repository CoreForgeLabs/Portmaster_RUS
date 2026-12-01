# Канал обновлений сообщества (community)

Документ описывает доработку форка Portmaster RUS: собственный канал обновлений вместо
официального апдейтера Safing. Код: `service/updates/community/`, HTTP-слой:
`service/core/community_api.go`, настройка: `service/core/update_config.go`.

## 1. Зачем это нужно

Официальный апдейтер Portmaster работает по **подписанному индексу** (ed25519, пакет
`jess/filesig`), в котором перечислен **весь** каталог бинарников. При обновлении он
сверяет каталог с индексом и всё, чего в индексе нет, **перемещает в purge-каталог и
удаляет**. Последствия для форка:

* `portmaster.zip` (локализованный UI) и `portmaster-core.exe` (ядро форка) заменяются
  апстримными сборками — локализация и доработки форка (например, исключённые папки) исчезают;
* любые наши дополнительные файлы в `C:\Program Files\Portmaster` будут удалены.

Поэтому на канале `community` официальный апдейтер **выключен**, а обновления берутся из
релизов репозитория `CoreForgeLabs/Portmaster_RUS` и заменяют ровно два файла.

## 2. Настройка канала

Опция ядра `core/updateChannel` (категория `Updates`, уровень `Expert`, применяется без
перезапуска, дефолт — `community`):

| Значение | Поведение |
|---|---|
| `community` (по умолчанию) | Работает описанный ниже канал. Официальные обновления бинарников выключены. |
| `official` | Наш канал молчит (все эндпоинты возвращают 400), официальный апдейтер Safing снова включён. Он заменит локализованные файлы апстримными. |
| `off` | Проверки обновлений ПО выключены полностью (и наши, и официальные). Обновления данных (intel) настраиваются отдельно, опцией `core/automaticIntelUpdates`. |

Меняется в GUI (Настройки → Обновления) или в `%ProgramData%\Portmaster\config.json`:

```json
{ "core": { "updateChannel": "community" } }
```

Названия и описания опции переведены: `base/i18n/translations/en.json` и `ru.json`
(ключ `core/updateChannel`, поля `name`, `description`, `category`).

## 3. Как это работает

### 3.1 Проверка

1. Запрос `GET https://api.github.com/repos/CoreForgeLabs/Portmaster_RUS/releases/latest`
   (заголовок `User-Agent` обязателен, иначе GitHub отвечает 403).
2. Тег релиза разбирается строгим шаблоном `^v?(\d+(?:\.\d+){2,3})(?:-r(\d+))?$` —
   например `v2.2.9-r3`. Чужой тег (не наш формат) считается ошибкой, а не «новой версией».
3. Версия сравнивается с текущей (`info.VersionNumber()`): сначала semver, затем русская
   ревизия `-rN`. `2.2.9-r3` новее, чем `2.2.9-r2`, и новее, чем `2.2.9`.
4. Собирается статус: текущая версия, доступная версия, тег, ссылка на релиз, заметки,
   список ассетов, `isNewer`. Статус кэшируется и отдаётся эндпоинтом `GET` без похода в сеть.

### 3.2 Манифест релиза

В релизе должен быть ассет `manifest-<версия>.json` (алиас `manifest.json`). Формат —
гибрид: поля в стиле индекса апстрима (`Name`, `Version`, `Published`, `Artifacts`) плюс
блок `RusManifest`:

```json
{
  "Name": "Portmaster RUS",
  "Version": "2.2.9-r3",
  "Published": "2026-12-01T10:00:00Z",
  "Artifacts": [ { "Filename": "portmaster.zip", "SHA256": "...", "URLs": ["..."] } ],
  "RusManifest": {
    "manifestVersion": 1,
    "channel": "stable",
    "tag": "v2.2.9-r3",
    "revision": 3,
    "upstream": { "tag": "v2.2.9", "version": "2.2.9" },
    "releaseUrl": "https://github.com/CoreForgeLabs/Portmaster_RUS/releases/tag/v2.2.9-r3",
    "requires": { "portmaster": "2.2.9", "kext": "2.2.9" },
    "artifacts": [
      {
        "filename": "portmaster-ru-2.2.9-r3.zip",
        "sha256": "...",
        "size": 12345678,
        "platform": "windows_amd64",
        "unpack": "zip",
        "installPath": "portmaster.zip",
        "urls": ["https://github.com/.../portmaster-ru-2.2.9-r3.zip"]
      }
    ]
  }
}
```

Проверки манифеста:

* версия манифеста обязана совпадать с тегом релиза (и `RusManifest.tag`, если задан) —
  иначе `ErrInvalidManifest`, установка не начнётся;
* `manifestVersion` не больше поддерживаемой (сейчас 1);
* у каждого нужного файла есть корректный SHA-256 (64 hex) и хотя бы один URL;
* URL — только `https` и только хост из белого списка: `github.com`,
  `api.github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`,
  `raw.githubusercontent.com`. `http` допускается только для loopback (нужно тестам);
* лимиты: ответ API 1 МиБ, манифест 2 МиБ, файл 256 МиБ, таймаут операции 2 минуты.

### 3.3 Установка

План установки строится **только** из белого списка `AllowedTargets`
(`service/updates/community/whitelist.go`): `portmaster.zip` и `portmaster-core.exe`.
Всё остальное из манифеста игнорируется, пути и `..` отбрасываются — манифест не может
заставить установщик тронуть другой файл.

Фазы (при ошибке на любой фазе установка не меняет каталог):

1. **Скачивание** в `<файл>.ru-update` рядом с целевым файлом + проверка размера (если задан)
   и SHA-256. При ошибке временные файлы удаляются.
2. **Бэкап**: текущие файлы копируются в `...\ru-backup\<текущая версия>\`.
3. **Замена** (rename-based, как в апстриме): текущий файл переименовывается в
   `<файл>.ru-old`, проверенный `.ru-update` переименовывается на его место. Если rename не
   удался — уже замененные файлы откатываются из `.ru-old`.
4. Удаление `.ru-old` — best effort: работающее ядро может держать файл, тогда он останется
   до следующей установки/перезапуска.

## 4. Что именно заменяется

| Файл | Заменяется |
|---|---|
| `portmaster-core.exe` | да — ядро форка |
| `portmaster.zip` | да — локализованный UI-бандл |
| `portmaster.exe` | **нет** |
| `assets.zip` | **нет** |
| `portmaster-kext.sys` | **нет** |
| `uninstall.exe` | **нет** |
| любые другие файлы форка | **нет** |

Никакого purge-каталога и сверки «лишних» файлов, в отличие от официального апдейтера,
здесь нет. Если релиз собран на другой базе апстрима, чем установленный `portmaster.exe`,
возможен рассинхрон версий — поэтому в манифесте есть `requires`/`upstream`; на них пока
только смотрит человек, автоматической проверки совместимости нет.

## 5. Бэкапы и ручной откат

Бэкап: `C:\ProgramData\Portmaster\ru-backup\<версия>\portmaster.zip` и
`...\portmaster-core.exe`, где `<версия>` — **та версия, которую заменяли** (например
`2.2.9-r2`; для сборки без разборчивой версии — `unknown`). Каталог накапливается: старые
версии не удаляются, при желании их можно чистить вручную.

Существующий снимок версии **не перезаписывается**: повторная установка того же релиза
(неудачный перезапуск ядра, сбой между двумя заменами, повтор после занятого файла)
сохраняет первый, самый старый снимок — иначе ручной откат потерял бы предыдущую версию.

Ручной откат (нужны права администратора; делать при остановленном ядре):

```powershell
Stop-Service PortmasterCore
Copy-Item 'C:\ProgramData\Portmaster\ru-backup\2.2.9-r2\portmaster-core.exe' 'C:\Program Files\Portmaster\portmaster-core.exe' -Force
Copy-Item 'C:\ProgramData\Portmaster\ru-backup\2.2.9-r2\portmaster.zip'      'C:\Program Files\Portmaster\portmaster.zip'      -Force
Start-Service PortmasterCore
```

Если файл занят, закройте Portmaster (трей) и остановите службу `PortmasterCore`; ядро
перезапускается само после установки, но ручная замена требует остановки службы.

## 6. Перезапуск после установки

`Install` возвращает `restartRequired: true` и сам ничего не перезапускает — это делает
вызывающий слой. HTTP-эндпоинт установки отвечает клиенту, а через 2 секунды вызывает
`instance.Restart()` — тот же механизм, что у официального апдейтера: событие рестарта,
флаг `ShouldRestart`, выход с кодом `23` (`RestartExitCode`) и `RestartService()` в
`cmds/cmdbase/service.go` для службы Windows. Если ядро запущено вручную (не как служба),
процесс просто завершится с кодом 23.

## 7. HTTP API

Все три эндпоинта доступны только при `core/updateChannel = community`; иначе HTTP 400.
Требуют аутентификации как остальные `/api/v1/*` (`PermitUser`), GUI подставляет ключ сам.

| Метод и путь | Что делает |
|---|---|
| `GET /api/v1/updates/community` | Последний известный статус без сети: `channel`, `currentVersion`, `availableVersion`, `installedVersion`, `tag`, `isNewer`, `releaseUrl`, `notes`, `publishedAt`, `manifestUrl`, `assets`, `checkedAt`. |
| `POST /api/v1/updates/community/check` | Запрашивает GitHub и обновляет статус. Возвращает текстовое сообщение «есть новее» / «нет новее». |
| `POST /api/v1/updates/community/install` | Скачивает и устанавливает последний релиз. Тело: `{"confirm": true}` (обязательно) и необязательный `{"tag": "v2.2.9-r3"}` — пин на конкретный релиз. `confirm=true` можно передать и в query. Ответ: установленная версия, каталог бэкапа, список файлов с SHA-256, признак необходимости перезапуска; затем ядро перезапускается. |

Коды ошибок: `400` — чужой канал, нет подтверждения, битый манифест, запрещённый URL;
`409` — ставить нечего (`ErrNothingToInstall`); прочее — как есть (5xx/сетевые).

Пример (PowerShell; порт и ключ API — как у остальных запросов к ядру):

```powershell
$key = '<api key>'
Invoke-RestMethod -Method Get  -Uri 'http://127.0.0.1:817/api/v1/updates/community' -Headers @{ Authorization = "Bearer $key" }
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:817/api/v1/updates/community/check' -Headers @{ Authorization = "Bearer $key" }
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:817/api/v1/updates/community/install' -Headers @{ Authorization = "Bearer $key" } -ContentType 'application/json' -Body '{"confirm":true}'
```

## 8. Риски

1. **Подписи нет.** Официальный индекс подписан ed25519, наш манифест — нет. Цепочка доверия:
   TLS до GitHub (доверие к корневым CA) + SHA-256, взятый из манифеста, который приходит по
   тому же TLS. Компрометация аккаунта `CoreForgeLabs` или релиза = произвольный код в
   `portmaster-core.exe`, который служба запустит как `LocalSystem`. Проверка подписи
   манифеста (свой ключ, `jess/filesig`) — желаемое следующее улучшение.
2. **Только два файла.** Целостность `portmaster.exe`/`assets.zip` не проверяется: они
   остаются от установщика, даже если релиз собран на другой базе апстрима.
3. **Нет автоматической проверки по расписанию** и нет уведомлений: канал активируется только
   вызовом `/check` (из GUI). Официальный планировщик на канале `community` выключен.
4. **Rate limit GitHub**: без токена — 60 запросов в час на IP; при исчерпании проверка
   вернёт ошибку 403.
5. **Занятые файлы**: если антивирус держит `portmaster-core.exe`, установка упадёт на фазе
   замены — каталог останется прежним (rollback есть), но обновиться не получится.
6. **Откат только вручную** (см. `5): при неудачном старте нового ядра автоматического
   возврата на предыдущую версию нет.
7. **Бэкапы растут**: чистки нет.

## 9. Что требуется от пользователя

* Решение: остаться на `community` (локализация сохраняется) или переключиться на
  `official` (обновления Safing, локализация теряется при первом же обновлении).
* Действие: в настройках нажать «Проверить обновления», затем подтвердить установку —
  подтверждение обязательно (`confirm: true`), случайно установку не запустить.
* Подождать: ядро само перезапустится через ~2 секунды после установки, GUI переподключится.
* UAC не нужен: установку выполняет служба `LocalSystem`.
* Права администратора нужны только для ручного отката из бэкапа.
* Свободное место под бэкапы (`%ProgramData%\Portmaster\ru-backup`, по ~2 файла на версию).

## 10. Что осталось (вне ядра)

* UI: карточка настройки канала, кнопка проверки, индикация доступной версии, подтверждение
  и прогресс установки, уведомление «перезапуск» — Angular + словари `assets/data/i18n/*.json`
  (в этой задаче не трогались).
* Автоматическая периодическая проверка на канале `community`.
* Подпись манифеста и проверка совместимости по `requires`/`upstream`.

## 11. Файлы и тесты

* `service/updates/community/community.go` — конфигурация, проверка релиза, статус, лимиты.
* `service/updates/community/manifest.go` — разбор манифеста, план установки, валидация URL и сумм.
* `service/updates/community/install.go` — скачивание, бэкап, атомарная замена, rollback.
* `service/updates/community/version.go` — версия и русская ревизия `-rN`.
* `service/updates/community/whitelist.go` — жёсткий белый список двух файлов.
* `service/core/community_api.go` — эндпоинты и отображение ошибок в HTTP-коды.
* `service/core/update_config.go` — опция `core/updateChannel` и переключение апдейтеров.
* Тесты: `service/updates/community/community_test.go` (в том числе проверка, что
  `portmaster.exe`, `assets.zip`, kext и `uninstall.exe` не тронуты),
  `service/core/update_channel_test.go` (опция, регистрация эндпоинтов, коды ошибок),
  `base/i18n/translations_test.go` (наличие перевода опции и паритет ключей en/ru).

Проверка:

```
go build ./cmds/portmaster-core ./service/updates/... ./service/core/...
go vet ./service/updates/... ./service/core/...
go test ./service/updates/community/... -count=1
go test ./service/core/... -run Update -count=1
go test ./base/i18n/... -count=1
```
