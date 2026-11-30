import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { TranslateService } from '@ngx-translate/core';
import { BehaviorSubject, firstValueFrom } from 'rxjs';

/** Ключ localStorage, в котором хранится выбранный язык интерфейса. */
export const LANGUAGE_STORAGE_KEY = 'portmaster-language';

/** Язык по умолчанию (он же фолбэк для неполных переводов). */
export const DEFAULT_LANGUAGE = 'en';

export interface Language {
  code: string;
  nativeName: string;
  englishName?: string;
  dir?: 'ltr' | 'rtl';
  /** процент переведённых строк, считается при сборке (scripts/gen-language-index.mjs) */
  coverage?: number;
}

interface LanguagesFile {
  default?: string;
  languages?: Language[];
}

/**
 * Аварийный список: используется, если не удалось прочитать
 * `assets/data/i18n/languages.json` (например, старая сборка).
 */
const FALLBACK_LANGUAGES: Language[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr', coverage: 100 },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', dir: 'ltr', coverage: 100 },
];

/** @deprecated оставлено для совместимости: актуальный список — `LocaleService.languages`. */
export const AVAILABLE_LANGUAGES: Language[] = FALLBACK_LANGUAGES;

/**
 * Выбор и переключение языка интерфейса.
 *
 * Список языков больше не зашит в коде: он читается из
 * `assets/data/i18n/languages.json`, который генерируется при сборке по наличию
 * файлов словарей. Положили `de.json` — немецкий появился в селекторе.
 *
 * Язык строк переключается сразу (ngx-translate), но форматирование дат и
 * подсказки (helptexts) фиксируются при загрузке приложения, поэтому после
 * смены языка интерфейс предлагает перезагрузиться: см. `needsReload$`.
 */
@Injectable({
  providedIn: 'root'
})
export class LocaleService {
  private readonly languages$ = new BehaviorSubject<Language[]>(FALLBACK_LANGUAGES);
  private readonly currentLang$ = new BehaviorSubject<string>(DEFAULT_LANGUAGE);
  private readonly needsReload$ = new BehaviorSubject<boolean>(false);
  /** язык, с которым приложение стартовало: нужен, чтобы понять, что части UI устарели */
  private bootLanguage = DEFAULT_LANGUAGE;

  /** список доступных языков (обновляется после чтения реестра) */
  readonly availableLanguages$ = this.languages$.asObservable();
  /** текущий язык интерфейса */
  readonly currentLanguage$ = this.currentLang$.asObservable();
  /** true, если для полного применения языка нужна перезагрузка страницы */
  readonly needsReload = this.needsReload$.asObservable();

  constructor(
    private readonly translate: TranslateService,
    private readonly http: HttpClient,
  ) {
    this.translate.setDefaultLang(DEFAULT_LANGUAGE);
    this.translate.addLangs(FALLBACK_LANGUAGES.map(l => l.code));

    // Реестр читается асинхронно, но UI не должен ждать: до ответа доступны en/ru.
    void this.init();
  }

  /** Синхронный снимок списка языков. */
  get languages(): Language[] {
    return this.languages$.value;
  }

  /** Язык, с которым стартовало приложение. */
  get bootLocale(): string {
    return this.bootLanguage;
  }

  private async init(): Promise<void> {
    const languages = await this.loadLanguages();
    if (languages.length > 0) {
      this.languages$.next(languages);
      this.translate.addLangs(languages.map(l => l.code));
    }

    const initial = this.resolveInitialLanguage(this.languages$.value);
    this.bootLanguage = initial;
    this.applyLanguage(initial, false);
  }

  /**
   * Читает реестр языков из бандла. Ошибка чтения не критична: остаётся
   * аварийный список en/ru.
   */
  private async loadLanguages(): Promise<Language[]> {
    try {
      const file = await firstValueFrom(
        this.http.get<LanguagesFile>('./assets/i18n/languages.json')
      );

      const languages = (file?.languages || [])
        .filter(l => !!l && typeof l.code === 'string' && l.code.length > 0)
        .map(l => ({
          code: l.code,
          nativeName: l.nativeName || l.code,
          englishName: l.englishName || l.nativeName || l.code,
          dir: l.dir === 'rtl' ? 'rtl' as const : 'ltr' as const,
          coverage: typeof l.coverage === 'number' ? l.coverage : undefined,
        }));

      return languages.length > 0 ? languages : FALLBACK_LANGUAGES;
    } catch (err) {
      console.warn('failed to load the language registry, falling back to en/ru', err);
      return FALLBACK_LANGUAGES;
    }
  }

  /**
   * Порядок выбора языка при старте: сохранённый выбор -> язык системы -> en.
   */
  private resolveInitialLanguage(languages: Language[]): string {
    const stored = this.getStoredLanguage();
    if (stored) {
      const match = this.findIn(languages, stored);
      if (match) {
        return match.code;
      }
    }

    const browser = this.getBrowserCultureLanguage();
    if (browser) {
      const match = this.findIn(languages, browser);
      if (match) {
        return match.code;
      }
    }

    return DEFAULT_LANGUAGE;
  }

  /** Полный код языка системы: 'ru-RU', 'zh-Hans-CN', 'pt-BR' ... */
  private getBrowserCultureLanguage(): string | undefined {
    try {
      const culture = (this.translate as any).getBrowserCultureLang?.();
      if (culture) {
        return culture;
      }

      if (typeof navigator !== 'undefined' && navigator.language) {
        return navigator.language;
      }
    } catch {
      // ignore
    }

    try {
      return this.translate.getBrowserLang() || undefined;
    } catch {
      return undefined;
    }
  }

  /** Совпадение по полному коду, затем по основному подтегу ('de-AT' -> 'de'). */
  private findIn(languages: Language[], code: string): Language | undefined {
    const raw = String(code || '').toLowerCase();
    if (raw === '') {
      return undefined;
    }

    const exact = languages.find(l => l.code.toLowerCase() === raw);
    if (exact) {
      return exact;
    }

    const primary = raw.split(/[-_]/)[0];
    return languages.find(l => l.code.toLowerCase().split(/[-_]/)[0] === primary);
  }

  /**
   * Переключает язык интерфейса. Неизвестный код игнорируется.
   */
  setLanguage(langCode: string): void {
    if (!this.isSupported(langCode)) {
      console.warn('unsupported language requested: ' + langCode);
      return;
    }

    this.applyLanguage(langCode, true);
  }

  private applyLanguage(langCode: string, persist: boolean): void {
    this.translate.use(langCode);
    this.currentLang$.next(langCode);

    if (persist) {
      try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, langCode);
      } catch {
        // localStorage может быть недоступен: язык всё равно применится к сессии
      }
    }

    // html[lang]/html[dir] нужны для скринридеров и для RTL-раскладки
    try {
      document.documentElement.lang = langCode;
      const isRtl = this.languages.find(l => l.code === langCode)?.dir === 'rtl';
      document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    } catch {
      // вне браузера (тесты) — не критично
    }

    this.needsReload$.next(persist && langCode !== this.bootLanguage);
  }

  getCurrentLanguage(): string {
    return this.currentLang$.value;
  }

  getLanguageByCode(code: string): Language | undefined {
    return this.languages.find(l => l.code === code) || this.findIn(this.languages, code);
  }

  isSupported(langCode: string): boolean {
    return this.findIn(this.languages, langCode) !== undefined;
  }

  /** Сохранённый язык из localStorage (может быть невалидным — проверять через isSupported). */
  getStoredLanguage(): string | undefined {
    try {
      return localStorage.getItem(LANGUAGE_STORAGE_KEY) || undefined;
    } catch {
      return undefined;
    }
  }

  /** Перезагрузка UI — используется подсказкой «применить язык полностью». */
  reloadUi(): void {
    try {
      window.location.reload();
    } catch {
      // ignore
    }
  }
}
