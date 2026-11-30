/**
 * Локали Angular и ng-zorro для каждого языка интерфейса.
 *
 * Зачем отдельный файл: `LOCALE_ID` и `NZ_I18N` вычисляются один раз при
 * загрузке приложения, а бандлеру нужны статические импорты (динамический
 * `import()` с `webpackInclude` поддерживал только два языка и ломался при
 * добавлении третьего).
 *
 * Чтобы добавить язык: добавить язык в `scripts/languages.mjs`, положить
 * словарь `assets/data/i18n/<code>.json`, и — если языка нет ниже — добавить
 * строку в `LOCALE_ENTRIES`.
 */
import { registerLocaleData } from '@angular/common';
import localeAr from '@angular/common/locales/ar';
import localeCs from '@angular/common/locales/cs';
import localeDe from '@angular/common/locales/de';
import localeEn from '@angular/common/locales/en';
import localeEnGb from '@angular/common/locales/en-GB';
import localeEs from '@angular/common/locales/es';
import localeFa from '@angular/common/locales/fa';
import localeFr from '@angular/common/locales/fr';
import localeHi from '@angular/common/locales/hi';
import localeId from '@angular/common/locales/id';
import localeIt from '@angular/common/locales/it';
import localeJa from '@angular/common/locales/ja';
import localeKo from '@angular/common/locales/ko';
import localeNl from '@angular/common/locales/nl';
import localePl from '@angular/common/locales/pl';
import localePt from '@angular/common/locales/pt';
import localeRo from '@angular/common/locales/ro';
import localeRu from '@angular/common/locales/ru';
import localeSv from '@angular/common/locales/sv';
import localeTr from '@angular/common/locales/tr';
import localeUk from '@angular/common/locales/uk';
import localeVi from '@angular/common/locales/vi';
import localeZhHans from '@angular/common/locales/zh-Hans';
import * as nzI18n from 'ng-zorro-antd/i18n';

export interface LocaleEntry {
  /** значение для LOCALE_ID (@angular/common) — оно же уходит в Intl/formatDate */
  localeId: string;
  /** объект локали ng-zorro для NZ_I18N */
  nzLocale: any;
  /** данные локали Angular для registerLocaleData() */
  data: any;
  /** направление письма */
  dir: 'ltr' | 'rtl';
}

const nz = nzI18n as any;

/**
 * Ключ — код языка интерфейса (тот же, что в `assets/data/i18n/<code>.json`).
 * 'en-US' добавлен как отдельная запись: это значение `core/locale` в апстриме.
 */
const LOCALE_ENTRIES: Record<string, LocaleEntry> = {
  'en':      { localeId: 'en-GB',    nzLocale: nz.en_GB, data: localeEnGb,  dir: 'ltr' },
  'en-US':   { localeId: 'en-US',    nzLocale: nz.en_US, data: localeEn,    dir: 'ltr' },
  'ru':      { localeId: 'ru',       nzLocale: nz.ru_RU, data: localeRu,    dir: 'ltr' },
  'uk':      { localeId: 'uk',       nzLocale: nz.uk_UA, data: localeUk,    dir: 'ltr' },
  'de':      { localeId: 'de',       nzLocale: nz.de_DE, data: localeDe,    dir: 'ltr' },
  'fr':      { localeId: 'fr',       nzLocale: nz.fr_FR, data: localeFr,    dir: 'ltr' },
  'es':      { localeId: 'es',       nzLocale: nz.es_ES, data: localeEs,    dir: 'ltr' },
  'pt-BR':   { localeId: 'pt-BR',    nzLocale: nz.pt_BR, data: localePt,    dir: 'ltr' },
  'it':      { localeId: 'it',       nzLocale: nz.it_IT, data: localeIt,    dir: 'ltr' },
  'pl':      { localeId: 'pl',       nzLocale: nz.pl_PL, data: localePl,    dir: 'ltr' },
  'cs':      { localeId: 'cs',       nzLocale: nz.cs_CZ, data: localeCs,    dir: 'ltr' },
  'nl':      { localeId: 'nl',       nzLocale: nz.nl_NL, data: localeNl,    dir: 'ltr' },
  'sv':      { localeId: 'sv',       nzLocale: nz.sv_SE, data: localeSv,    dir: 'ltr' },
  'ro':      { localeId: 'ro',       nzLocale: nz.ro_RO, data: localeRo,    dir: 'ltr' },
  'tr':      { localeId: 'tr',       nzLocale: nz.tr_TR, data: localeTr,    dir: 'ltr' },
  'zh-CN':   { localeId: 'zh-Hans',  nzLocale: nz.zh_CN, data: localeZhHans, dir: 'ltr' },
  'ja':      { localeId: 'ja',       nzLocale: nz.ja_JP, data: localeJa,    dir: 'ltr' },
  'ko':      { localeId: 'ko',       nzLocale: nz.ko_KR, data: localeKo,    dir: 'ltr' },
  'id':      { localeId: 'id',       nzLocale: nz.id_ID, data: localeId,    dir: 'ltr' },
  'vi':      { localeId: 'vi',       nzLocale: nz.vi_VN, data: localeVi,    dir: 'ltr' },
  'hi':      { localeId: 'hi',       nzLocale: nz.hi_IN, data: localeHi,    dir: 'ltr' },
  'ar':      { localeId: 'ar',       nzLocale: nz.ar_EG, data: localeAr,    dir: 'rtl' },
  'fa':      { localeId: 'fa',       nzLocale: nz.fa_IR, data: localeFa,    dir: 'rtl' },
};

export const DEFAULT_LOCALE_KEY = 'en';

/** Нормализует код ('pt-br' -> 'pt-BR', 'zh' -> 'zh-CN', 'de-AT' -> 'de'). */
export function normalizeLocaleKey(code?: string | null): string {
  if (!code) {
    return DEFAULT_LOCALE_KEY;
  }

  const raw = String(code).trim();
  const exact = Object.keys(LOCALE_ENTRIES).find(k => k.toLowerCase() === raw.toLowerCase());
  if (exact) {
    return exact;
  }

  const primary = raw.toLowerCase().split(/[-_]/)[0];
  return Object.keys(LOCALE_ENTRIES).find(k => k.toLowerCase() === primary)
      || Object.keys(LOCALE_ENTRIES).find(k => k.toLowerCase().split(/[-_]/)[0] === primary)
      || DEFAULT_LOCALE_KEY;
}

export function localeEntryFor(code?: string | null): LocaleEntry {
  return LOCALE_ENTRIES[normalizeLocaleKey(code)] || LOCALE_ENTRIES[DEFAULT_LOCALE_KEY];
}

/**
 * Регистрирует данные локали в @angular/common и возвращает запись.
 * Повторная регистрация того же языка безопасна: Angular просто перезапишет запись.
 */
export function registerLocaleFor(code?: string | null): LocaleEntry {
  const entry = localeEntryFor(code);
  try {
    registerLocaleData(entry.data, entry.localeId);
  } catch (err) {
    console.error('failed to register locale data for ' + entry.localeId, err);
  }
  return entry;
}

export function isRtlLanguage(code?: string | null): boolean {
  return localeEntryFor(code).dir === 'rtl';
}
