package community

import "testing"

// Манифест релиза описывает версию апстрима ("2.2.9"), а русская ревизия живёт в теге
// и в RusManifest. Регрессия: сравнение версии манифеста с тегом вместе с ревизией
// отвергало любой настоящий релиз форка ("2.2.9" != "v2.2.9-r7"), и установка через
// канал обновлений не работала никогда.
func TestManifestMatchesReleaseWithRevision(t *testing.T) {
	status := &Status{Tag: "v2.2.9-r7", AvailableVersion: "2.2.9-r7", CurrentVersion: "2.2.9"}

	tests := []struct {
		name    string
		version string
		rus     RusManifest
		wantErr bool
	}{
		{
			name:    "версия апстрима и тег с ревизией",
			version: "2.2.9",
			rus:     RusManifest{Tag: "v2.2.9-r7", Revision: 7},
		},
		{
			name:    "полная версия с ревизией тоже подходит",
			version: "2.2.9-r7",
			rus:     RusManifest{Tag: "v2.2.9-r7", Revision: 7},
		},
		{
			name:    "RusManifest без тега и ревизии",
			version: "2.2.9",
		},
		{
			name:    "другая версия апстрима",
			version: "2.2.8",
			rus:     RusManifest{Tag: "v2.2.9-r7", Revision: 7},
			wantErr: true,
		},
		{
			name:    "другой тег",
			version: "2.2.9",
			rus:     RusManifest{Tag: "v2.2.9-r6", Revision: 7},
			wantErr: true,
		},
		{
			name:    "другая ревизия",
			version: "2.2.9",
			rus:     RusManifest{Tag: "v2.2.9-r7", Revision: 6},
			wantErr: true,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			m := &Manifest{Version: tc.version, RusManifest: tc.rus}
			err := m.matchesRelease(status)
			if tc.wantErr && err == nil {
				t.Fatalf("ожидалась ошибка для версии %q и RusManifest %+v", tc.version, tc.rus)
			}
			if !tc.wantErr && err != nil {
				t.Fatalf("неожиданная ошибка: %s", err)
			}
		})
	}
}
