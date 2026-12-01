package config

// Регрессия: migrateValue сравнивал старое и новое значение через "!=", что
// паникует ("comparing uncomparable type []string"), если миграция возвращает
// срез того же типа. Сработало на миграции filter/excludePaths при установке
// значения через API ([]string -> []string). Тест фиксирует, что сравнение
// безопасно для срезов и что значение всё равно подменяется.

import (
	"reflect"
	"testing"
)

func sliceMigration(option *Option, value any) any {
	entries, ok := value.([]string)
	if !ok {
		return value
	}
	out := make([]string, 0, len(entries))
	for _, entry := range entries {
		if entry != "" {
			out = append(out, entry)
		}
	}
	return out
}

func TestMigrateValueWithSliceSameType(t *testing.T) {
	option := &Option{
		Key:        "test/migrate-slice",
		Name:       "Migrate Slice",
		OptType:    OptTypeStringArray,
		Migrations: []MigrationFunc{sliceMigration},
	}

	// Миграция меняет содержимое, но тип остаётся []string: раньше здесь была паника.
	got := migrateValue(option, []string{"a", "", "b"})
	if !reflect.DeepEqual(got, []string{"a", "b"}) {
		t.Fatalf("migrateValue: получено %#v, ожидалось [a b]", got)
	}

	// Значение не изменилось: миграция должна вернуть эквивалентный срез без паники.
	got = migrateValue(option, []string{"a", "b"})
	if !reflect.DeepEqual(got, []string{"a", "b"}) {
		t.Fatalf("migrateValue без изменений: получено %#v", got)
	}

	// Пустой срез не должен превращаться в nil.
	got = migrateValue(option, []string{})
	if !reflect.DeepEqual(got, []string{}) {
		t.Fatalf("migrateValue пустого среза: получено %#v", got)
	}

	// Неверный тип миграцию проходит насквозь.
	got = migrateValue(option, []any{"x"})
	if !reflect.DeepEqual(got, []any{"x"}) {
		t.Fatalf("migrateValue чужого типа: получено %#v", got)
	}
}

func TestMigrateValueStringUnchanged(t *testing.T) {
	identity := func(option *Option, value any) any { return value }
	option := &Option{
		Key:        "test/migrate-identity",
		Name:       "Migrate Identity",
		OptType:    OptTypeString,
		Migrations: []MigrationFunc{identity},
	}

	if got := migrateValue(option, "same"); got != "same" {
		t.Fatalf("migrateValue: получено %#v", got)
	}
}
