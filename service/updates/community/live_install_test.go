//go:build live

// Живая проверка установки обновления: скачивает настоящий релиз из GitHub и ставит его в
// ВРЕМЕННЫЙ каталог — рабочая установка Portmaster не затрагивается. Проверяются суммы,
// размеры, бэкап старых файлов, отсутствие мусорных .ru-update/.ru-old и содержимое zip.
//
// Запуск:
//
//	PORTMASTER_RU_LIVE=1 go test -tags live -run TestLiveCommunityInstall -v ./service/updates/community/
//
// Скачивается ~46 МБ (portmaster.zip + portmaster-core.exe), поэтому тест не для каждого прогона.

package community

import (
	"archive/zip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestLiveCommunityInstall(t *testing.T) {
	if os.Getenv("PORTMASTER_RU_LIVE") == "" {
		t.Skip("живой тест: задайте PORTMASTER_RU_LIVE=1")
	}

	dir := t.TempDir()
	bin := filepath.Join(dir, "bin")
	if err := os.MkdirAll(bin, 0o755); err != nil {
		t.Fatalf("каталог установки: %s", err)
	}
	// Подкладываем «старые» файлы, чтобы проверить бэкап.
	oldContents := map[string]string{
		"portmaster.zip":      "OLD ZIP CONTENT",
		"portmaster-core.exe": "OLD CORE CONTENT",
	}
	for name, body := range oldContents {
		if err := os.WriteFile(filepath.Join(bin, name), []byte(body), 0o644); err != nil {
			t.Fatalf("старый %s: %s", name, err)
		}
	}

	cfg := Config{
		BinDir:         bin,
		BackupDir:      filepath.Join(dir, "backup"),
		CacheFile:      filepath.Join(dir, "release-cache.json"),
		CurrentVersion: "2.2.9",
		Timeout:        10 * time.Minute,
	}
	if err := Configure(cfg); err != nil {
		t.Fatalf("Configure: %s", err)
	}
	ctx := context.Background()

	// 1. Без подтверждения установка обязана отказаться, не трогая файлы.
	if _, err := Install(ctx, ChannelCommunity, InstallOptions{}); !errors.Is(err, ErrConfirmationRequired) {
		t.Fatalf("без Confirm ожидался ErrConfirmationRequired, получено %v", err)
	}
	if body, err := os.ReadFile(filepath.Join(bin, "portmaster.zip")); err != nil || string(body) != oldContents["portmaster.zip"] {
		t.Fatalf("после отказа файлы изменились: %q, %v", string(body), err)
	}

	// 2. Ожидания берём из самого релиза: статус + манифест.
	status, err := Check(ctx, ChannelCommunity)
	if err != nil {
		t.Fatalf("Check: %s", err)
	}
	if !status.IsNewer || status.ManifestURL == "" {
		t.Fatalf("устанавливать нечего: тег %s, новее %v", status.Tag, status.IsNewer)
	}
	data, err := getLimited(ctx, CurrentConfig(), status.ManifestURL, maxManifestSize, true)
	if err != nil {
		t.Fatalf("манифест: %s", err)
	}
	manifest, err := ParseManifest(data)
	if err != nil {
		t.Fatalf("разбор манифеста: %s", err)
	}
	expected := make(map[string]InstallFile)
	plan, err := manifest.InstallPlan(DefaultAllowedHosts)
	if err != nil {
		t.Fatalf("InstallPlan: %s", err)
	}
	for _, f := range plan {
		expected[f.Name] = f
	}

	// 3. Чужой тег не должен подходить под «последний релиз».
	if _, err := Install(ctx, ChannelCommunity, InstallOptions{Confirm: true, Tag: "v0.0.1-r1"}); err == nil {
		t.Error("установка по чужому тегу не отказала")
	}

	// 4. Настоящая установка во временный каталог.
	started := time.Now()
	result, err := Install(ctx, ChannelCommunity, InstallOptions{Confirm: true})
	if err != nil {
		t.Fatalf("Install: %s", err)
	}
	t.Logf("установлено %s за %s, бэкап в %s", result.Version, time.Since(started).Round(time.Second), result.BackupDir)
	// Проверяем не равенство, а направление: сразу после публикации край CDN ещё
	// отдаёт прошлый /releases/latest, поэтому Check мог показать более старую
	// версию, чем та, которую поставил Install (он идёт мимо кэша). Ошибочно ровно
	// обратное: установить старше того, что показано пользователю.
	installedVer, err := ParseVersion(result.Version)
	if err != nil {
		t.Fatalf("версия установленного релиза %q не разбирается: %s", result.Version, err)
	}
	offeredVer, err := ParseVersion(status.AvailableVersion)
	if err != nil {
		t.Fatalf("версия из статуса %q не разбирается: %s", status.AvailableVersion, err)
	}
	if installedVer.Number.Compare(offeredVer.Number) < 0 {
		t.Errorf("установлена версия %q, а пользователю предлагалась более новая %q", result.Version, status.AvailableVersion)
	}
	if installedVer.Revision < offeredVer.Revision {
		t.Errorf("установлена ревизия %q, а предлагалась более новая %q", result.Version, status.AvailableVersion)
	}
	if installedVer.Revision > offeredVer.Revision {
		t.Logf("сеть отстала: показана %s, установлена %s (установка идёт мимо кэша)", status.AvailableVersion, result.Version)
	}
	if !result.RestartRequired {
		t.Error("RestartRequired не выставлен")
	}
	if len(result.Files) != len(expected) {
		t.Errorf("установлено %d файлов, ожидалось %d", len(result.Files), len(expected))
	}

	// 5. Содержимое каталога: суммы, размеры, бэкап, никакого мусора.
	for name, want := range expected {
		path := filepath.Join(bin, name)
		info, err := os.Stat(path)
		if err != nil {
			t.Errorf("%s не установлен: %s", name, err)
			continue
		}
		if want.Size > 0 && info.Size() != want.Size {
			t.Errorf("%s: размер %d, в манифесте %d", name, info.Size(), want.Size)
		}
		sum, err := sha256File(path)
		if err != nil {
			t.Errorf("%s: %s", name, err)
			continue
		}
		if sum != want.SHA256 {
			t.Errorf("%s: sha256 %s, в манифесте %s", name, sum, want.SHA256)
		}
	}
	for name, body := range oldContents {
		backupPath := filepath.Join(result.BackupDir, name)
		got, err := os.ReadFile(backupPath)
		if err != nil {
			t.Errorf("бэкап %s: %s", name, err)
			continue
		}
		if string(got) != body {
			t.Errorf("бэкап %s содержит %q вместо %q", name, string(got), body)
		}
	}
	entries, err := os.ReadDir(bin)
	if err != nil {
		t.Fatalf("чтение каталога: %s", err)
	}
	for _, e := range entries {
		name := e.Name()
		if strings.HasSuffix(name, stagedSuffix) || strings.HasSuffix(name, oldSuffix) {
			t.Errorf("в каталоге остался временный файл %s", name)
		}
		if _, ok := expected[name]; !ok {
			t.Errorf("в каталоге появился лишний файл %s", name)
		}
	}

	// 6. Установленное ядро сообщает версию с русской ревизией: именно эту строку канал
	// обновлений берёт как текущую, поэтому после установки релиз уже не предлагается.
	// Сравниваем с тем, что реально установлено (result.Version), а не со статусом,
	// прочитанным раньше по сети: сразу после публикации край CDN ещё отдаёт прошлый
	// /releases/latest, и такая проверка падала бы на гонке, а не на дефекте.
	selfVersion := exec.CommandContext(ctx, filepath.Join(bin, "portmaster-core.exe"), "version")
	selfVersion.Dir = bin
	versionOut, err := selfVersion.Output()
	if err != nil {
		t.Fatalf("version установленного ядра: %s", err)
	}
	if !strings.Contains(string(versionOut), result.Version) {
		t.Errorf("ядро сообщает %q, ожидалась версия %q", strings.SplitN(string(versionOut), "\n", 2)[0], result.Version)
	}
	t.Logf("установленное ядро: %s", strings.SplitN(string(versionOut), "\n", 2)[0])

	// 7. Установленный zip — валидный архив со словарями интерфейса.
	zipPath := filepath.Join(bin, "portmaster.zip")
	r, err := zip.OpenReader(zipPath)
	if err != nil {
		t.Fatalf("portmaster.zip не открывается: %s", err)
	}
	defer r.Close()
	entriesInZip := make(map[string]bool, len(r.File))
	for _, f := range r.File {
		entriesInZip[f.Name] = true
	}
	for _, want := range []string{"assets/i18n/ru.json", "assets/i18n/en.json", "assets/i18n/ar.json"} {
		if !entriesInZip[want] {
			t.Errorf("в установленном zip нет %s", want)
		}
	}
	if len(r.File) < 25 {
		t.Errorf("в установленном zip %d записей, ожидалось не меньше 25", len(r.File))
	}
	t.Logf("в установленном zip %d записей", len(r.File))
}

func sha256File(path string) (string, error) {
	f, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return "", err
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}
