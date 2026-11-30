// Единый реестр языков форка Portmaster RUS.
// Используется скриптами сборки (gen-language-index.mjs, verify-i18n.mjs) и как
// справка для UI: UI читает готовый assets/data/i18n/languages.json.
//
// Поля:
//   code          — код языка = имя файла словаря (assets/data/i18n/<code>.json)
//   nativeName    — самоназвание (показывается в селекторе)
//   englishName   — английское название (для поиска и документации)
//   dir           — направление письма ('ltr' | 'rtl')
//   angularLocale — id локали @angular/common/locales (нужен для formatDate/Intl)
//   nzLocale      — объект локали ng-zorro-antd/i18n
//   plural        — категории множественного числа CLDR
//   status        — 'ready' (перевод полный), 'partial' (есть пробелы), 'planned' (словаря ещё нет)

export const DEFAULT_LANGUAGE = 'en';

/** @type {{code:string,nativeName:string,englishName:string,dir:'ltr'|'rtl',angularLocale:string,nzLocale:string,plural:string[],status:'ready'|'partial'|'planned'}[]} */
export const KNOWN_LANGUAGES = [
  { code: 'en',    nativeName: 'English',              englishName: 'English',              dir: 'ltr', angularLocale: 'en-GB',   nzLocale: 'en_GB', plural: ['one', 'other'],                                  status: 'ready' },
  { code: 'ru',    nativeName: 'Русский',              englishName: 'Russian',              dir: 'ltr', angularLocale: 'ru',      nzLocale: 'ru_RU', plural: ['one', 'few', 'many', 'other'],                   status: 'ready' },
  { code: 'uk',    nativeName: 'Українська',           englishName: 'Ukrainian',            dir: 'ltr', angularLocale: 'uk',      nzLocale: 'uk_UA', plural: ['one', 'few', 'many', 'other'],                   status: 'planned' },
  { code: 'de',    nativeName: 'Deutsch',              englishName: 'German',               dir: 'ltr', angularLocale: 'de',      nzLocale: 'de_DE', plural: ['one', 'other'],                                  status: 'planned' },
  { code: 'fr',    nativeName: 'Français',             englishName: 'French',               dir: 'ltr', angularLocale: 'fr',      nzLocale: 'fr_FR', plural: ['one', 'many', 'other'],                          status: 'planned' },
  { code: 'es',    nativeName: 'Español',              englishName: 'Spanish',              dir: 'ltr', angularLocale: 'es',      nzLocale: 'es_ES', plural: ['one', 'many', 'other'],                          status: 'planned' },
  { code: 'pt-BR', nativeName: 'Português (Brasil)',   englishName: 'Portuguese (Brazil)',  dir: 'ltr', angularLocale: 'pt',      nzLocale: 'pt_BR', plural: ['one', 'many', 'other'],                          status: 'planned' },
  { code: 'it',    nativeName: 'Italiano',             englishName: 'Italian',              dir: 'ltr', angularLocale: 'it',      nzLocale: 'it_IT', plural: ['one', 'many', 'other'],                          status: 'planned' },
  { code: 'pl',    nativeName: 'Polski',               englishName: 'Polish',               dir: 'ltr', angularLocale: 'pl',      nzLocale: 'pl_PL', plural: ['one', 'few', 'many', 'other'],                   status: 'planned' },
  { code: 'cs',    nativeName: 'Čeština',              englishName: 'Czech',                dir: 'ltr', angularLocale: 'cs',      nzLocale: 'cs_CZ', plural: ['one', 'few', 'many', 'other'],                   status: 'planned' },
  { code: 'nl',    nativeName: 'Nederlands',           englishName: 'Dutch',                dir: 'ltr', angularLocale: 'nl',      nzLocale: 'nl_NL', plural: ['one', 'other'],                                  status: 'planned' },
  { code: 'sv',    nativeName: 'Svenska',              englishName: 'Swedish',              dir: 'ltr', angularLocale: 'sv',      nzLocale: 'sv_SE', plural: ['one', 'other'],                                  status: 'planned' },
  { code: 'ro',    nativeName: 'Română',               englishName: 'Romanian',             dir: 'ltr', angularLocale: 'ro',      nzLocale: 'ro_RO', plural: ['one', 'few', 'other'],                           status: 'planned' },
  { code: 'tr',    nativeName: 'Türkçe',               englishName: 'Turkish',              dir: 'ltr', angularLocale: 'tr',      nzLocale: 'tr_TR', plural: ['one', 'other'],                                  status: 'planned' },
  { code: 'zh-CN', nativeName: '简体中文',             englishName: 'Chinese (Simplified)', dir: 'ltr', angularLocale: 'zh-Hans', nzLocale: 'zh_CN', plural: ['other'],                                         status: 'planned' },
  { code: 'ja',    nativeName: '日本語',               englishName: 'Japanese',             dir: 'ltr', angularLocale: 'ja',      nzLocale: 'ja_JP', plural: ['other'],                                         status: 'planned' },
  { code: 'ko',    nativeName: '한국어',               englishName: 'Korean',               dir: 'ltr', angularLocale: 'ko',      nzLocale: 'ko_KR', plural: ['other'],                                         status: 'planned' },
  { code: 'id',    nativeName: 'Bahasa Indonesia',     englishName: 'Indonesian',           dir: 'ltr', angularLocale: 'id',      nzLocale: 'id_ID', plural: ['other'],                                         status: 'planned' },
  { code: 'vi',    nativeName: 'Tiếng Việt',           englishName: 'Vietnamese',           dir: 'ltr', angularLocale: 'vi',      nzLocale: 'vi_VN', plural: ['other'],                                         status: 'planned' },
  { code: 'hi',    nativeName: 'हिन्दी',                  englishName: 'Hindi',                dir: 'ltr', angularLocale: 'hi',      nzLocale: 'hi_IN', plural: ['one', 'other'],                                  status: 'planned' },
  { code: 'ar',    nativeName: 'العربية',              englishName: 'Arabic',               dir: 'rtl', angularLocale: 'ar',      nzLocale: 'ar_EG', plural: ['zero', 'one', 'two', 'few', 'many', 'other'],     status: 'planned' },
  { code: 'fa',    nativeName: 'فارسی',                englishName: 'Persian',              dir: 'rtl', angularLocale: 'fa',      nzLocale: 'fa_IR', plural: ['one', 'other'],                                  status: 'planned' },
];

export function languageByCode(code) {
  if (!code) return undefined;
  const lower = String(code).toLowerCase();
  return KNOWN_LANGUAGES.find((l) => l.code.toLowerCase() === lower)
      || KNOWN_LANGUAGES.find((l) => l.code.toLowerCase().split('-')[0] === lower.split('-')[0]);
}
