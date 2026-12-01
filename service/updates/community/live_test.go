//go:build live

// Живой тест канала обновлений сообщества: ходит в сеть и проверяет настоящий релиз
// CoreForgeLabs/Portmaster_RUS. В обычный прогон (go test ./...) не попадает: без сети и
// без опубликованного релиза он не имеет смысла.
//
// Запуск:
//
//	PORTMASTER_RU_LIVE=1 go test -tags live -run TestLiveCommunityChannel -v ./service/updates/community/
//
// Тест идёт тем же кодом, что и ядро при проверке обновлений: fetchRelease (API с ETag и
// откатом на manifest.json), ParseVersion, ParseManifest, InstallPlan. Поэтому он доказывает
// не «в релизе лежат файлы», а «ядро эту сборку увидит и сможет поставить».

package community

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

var (
	liveTagPattern       = regexp.MustCompile(`^v2\.2\.9-r\d+$`)
	liveVersionPattern   = regexp.MustCompile(`^2\.2\.9-r\d+$`)
	liveSHA256Pattern    = regexp.MustCompile(`^[0-9a-f]{64}$`)
	liveRequiredAssets   = []string{"portmaster.zip", "portmaster-core.exe", "manifest.json"}
	liveRequiredInstalls = []string{"portmaster.zip", "portmaster-core.exe"}
)

func TestLiveCommunityChannel(t *testing.T) {
	if os.Getenv("PORTMASTER_RU_LIVE") == "" {
		t.Skip("живой тест: задайте PORTMASTER_RU_LIVE=1")
	}

	dir := t.TempDir()
	cfg := Config{
		BinDir:         dir,
		BackupDir:      filepath.Join(dir, "backup"),
		CacheFile:      filepath.Join(dir, "release-cache.json"),
		CurrentVersion: "2.2.9",
	}
	if err := Configure(cfg); err != nil {
		t.Fatalf("Configure: %s", err)
	}

	ctx := context.Background()
	status, err := Check(ctx, ChannelCommunity)
	if err != nil {
		t.Fatalf("Check: %s", err)
	}
	t.Logf("канал %s: текущая %s, доступна %s, тег %s, ассетов %d, из кэша %v",
		status.Channel, status.CurrentVersion, status.AvailableVersion, status.Tag,
		len(status.Assets), status.Stale)

	// 1. Тег релиза этого форка.
	if !liveTagPattern.MatchString(status.Tag) {
		t.Errorf("тег %q не похож на v2.2.9-rN", status.Tag)
	}
	// AvailableVersion повторяет тег без префикса: 2.2.9-r7, а не просто 2.2.9.
	if !liveVersionPattern.MatchString(status.AvailableVersion) {
		t.Errorf("версия релиза %q, ожидалась 2.2.9-rN", status.AvailableVersion)
	}
	if !status.IsNewer {
		t.Errorf("релиз %s не считается новее 2.2.9", status.Tag)
	}
	if status.ReleaseURL == "" || !strings.HasPrefix(status.ReleaseURL, "https://github.com/") {
		t.Errorf("ссылка на релиз странная: %q", status.ReleaseURL)
	}
	if strings.TrimSpace(status.Notes) == "" {
		t.Error("у релиза пустые заметки: в диалоге обновления будет пусто")
	}
	if status.PublishedAt.IsZero() || status.CheckedAt.IsZero() {
		t.Errorf("нет дат: опубликован %v, проверен %v", status.PublishedAt, status.CheckedAt)
	}

	// 2. Ассеты: имена, которые ждёт установщик и скрипт проверки релиза.
	assets := make(map[string]int64, len(status.Assets))
	for _, a := range status.Assets {
		assets[a.Name] = a.Size
	}
	for _, name := range liveRequiredAssets {
		if _, ok := assets[name]; !ok {
			t.Errorf("в релизе нет ассета %s (есть: %s)", name, strings.Join(assetNames(assets), ", "))
		}
	}
	if size := assets["portmaster.zip"]; size < 1<<20 {
		t.Errorf("portmaster.zip подозрительно мал: %d байт", size)
	}
	if size := assets["portmaster-core.exe"]; size < 10<<20 {
		t.Errorf("portmaster-core.exe подозрительно мал: %d байт", size)
	}

	// 3. Манифест скачивается и разбирается тем же ограниченным клиентом, что у установщика.
	if status.ManifestURL == "" {
		t.Fatal("ядро не нашло manifest.json среди ассетов")
	}
	data, err := getLimited(ctx, CurrentConfig(), status.ManifestURL, maxManifestSize, true)
	if err != nil {
		t.Fatalf("манифест не скачался (%s): %s", status.ManifestURL, err)
	}
	if len(data) > 0 && data[0] == 0xEF {
		t.Error("манифест с меткой BOM: так быть не должно")
	}
	manifest, err := ParseManifest(data)
	if err != nil {
		t.Fatalf("манифест не разобрался: %s", err)
	}
	if manifest.RusManifest.Tag != status.Tag {
		t.Errorf("манифест описывает тег %q, а релиз %q", manifest.RusManifest.Tag, status.Tag)
	}
	// В манифесте канал назван по имени релизного канала репозитория (stable-ru),
	// а не значением настройки core/updateChannel (community|official|off).
	if manifest.RusManifest.Channel != "stable-ru" {
		t.Errorf("канал в манифесте %q, ожидался stable-ru", manifest.RusManifest.Channel)
	}
	if manifest.RusManifest.Revision < 1 {
		t.Errorf("ревизия в манифесте %d", manifest.RusManifest.Revision)
	}
	if manifest.RusManifest.Upstream.Version != "2.2.9" {
		t.Errorf("база апстрима в манифесте %q", manifest.RusManifest.Upstream.Version)
	}

	// 4. План установки: только два файла, разрешённые хосты, sha256 в нижнем регистре.
	plan, err := manifest.InstallPlan(DefaultAllowedHosts)
	if err != nil {
		t.Fatalf("InstallPlan: %s", err)
	}
	planned := make(map[string]InstallFile, len(plan))
	for _, f := range plan {
		planned[f.Name] = f
	}
	for _, name := range liveRequiredInstalls {
		f, ok := planned[name]
		if !ok {
			t.Errorf("в плане установки нет %s (план: %s)", name, strings.Join(installNames(plan), ", "))
			continue
		}
		if !liveSHA256Pattern.MatchString(f.SHA256) {
			t.Errorf("%s: sha256 %q", name, f.SHA256)
		}
		if f.Size != assets[name] {
			t.Errorf("%s: размер в плане %d, в релизе %d", name, f.Size, assets[name])
		}
		if !strings.HasPrefix(f.URL, "https://") {
			t.Errorf("%s: ссылка не https: %s", name, f.URL)
		}
	}
	if len(plan) != len(liveRequiredInstalls) {
		t.Errorf("план установки трогает %d файлов, ожидалось %d", len(plan), len(liveRequiredInstalls))
	}

	// 5. Ядро, которое уже несёт этот релиз, не должно видеть его как обновление:
	// иначе после установки канал предлагал бы поставить тот же релиз снова.
	installedCfg := CurrentConfig()
	installedCfg.CurrentVersion = status.AvailableVersion
	if err := Configure(installedCfg); err != nil {
		t.Fatalf("Configure(installed): %s", err)
	}
	installedStatus, err := Check(ctx, ChannelCommunity)
	if err != nil {
		t.Fatalf("Check(installed): %s", err)
	}
	if installedStatus.IsNewer {
		t.Errorf("ядро %s считает %s новее себя", status.AvailableVersion, installedStatus.Tag)
	}
	if _, err := Install(ctx, ChannelCommunity, InstallOptions{Confirm: true}); !errors.Is(err, ErrNothingToInstall) {
		t.Errorf("Install для уже установленного релиза вернул %v, ожидался ErrNothingToInstall", err)
	}
	// Дальше работаем с исходной конфигурацией.
	if err := Configure(cfg); err != nil {
		t.Fatalf("Configure(restore): %s", err)
	}

	// 5. Повторная проверка: кэш ETag не ломает ответ (304 не съедает квоту GitHub).
	again, err := Check(ctx, ChannelCommunity)
	if err != nil {
		t.Fatalf("повторная проверка: %s", err)
	}
	if again.Tag != status.Tag {
		t.Errorf("повторная проверка вернула другой тег: %q вместо %q", again.Tag, status.Tag)
	}
	if _, err := os.Stat(cfg.CacheFile); err != nil {
		t.Errorf("кэш релиза не создан: %s", err)
	}
}

func assetNames(m map[string]int64) []string {
	out := make([]string, 0, len(m))
	for name := range m {
		out = append(out, name)
	}
	return out
}

func installNames(plan []InstallFile) []string {
	out := make([]string, 0, len(plan))
	for _, f := range plan {
		out = append(out, f.Name)
	}
	return out
}
