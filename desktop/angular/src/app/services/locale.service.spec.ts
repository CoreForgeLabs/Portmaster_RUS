import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY, Language, LocaleService } from './locale.service';

/** The asset LocaleService loads the language registry from. */
const REGISTRY_URL = './assets/i18n/languages.json';

/** The registry as it is generated into "assets/i18n/languages.json". */
const REGISTRY: Language[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr', coverage: 100 },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', dir: 'ltr', coverage: 99 },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', dir: 'ltr', coverage: 95 },
  { code: 'pt-BR', nativeName: 'Português (Brasil)', englishName: 'Portuguese (Brazil)', dir: 'ltr', coverage: 98 },
  { code: 'zh-CN', nativeName: '简体中文', englishName: 'Chinese (Simplified)', dir: 'ltr', coverage: 99 },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl', coverage: 98 },
  { code: 'fa', nativeName: 'فارسی', englishName: 'Persian', dir: 'rtl', coverage: 98 },
];

/** Replacement for TranslateService: only the calls LocaleService makes. */
class FakeTranslateService {
  browserLang = 'en';
  browserCultureLang = 'en-US';

  readonly defaultLangs: string[] = [];
  readonly addedLangs: string[][] = [];
  readonly used: string[] = [];

  readonly setDefaultLang = jasmine.createSpy('setDefaultLang').and.callFake((lang: string) => {
    this.defaultLangs.push(lang);
  });

  readonly addLangs = jasmine.createSpy('addLangs').and.callFake((langs: string[]) => {
    this.addedLangs.push([...langs]);
  });

  readonly use = jasmine.createSpy('use').and.callFake((lang: string) => {
    this.used.push(lang);
  });

  readonly getBrowserLang = jasmine.createSpy('getBrowserLang').and.callFake(() => this.browserLang);

  readonly getBrowserCultureLang = jasmine
    .createSpy('getBrowserCultureLang')
    .and.callFake(() => this.browserCultureLang);
}

/** Lets the pending promise of LocaleService.init() settle. */
function flushAsync(): Promise<void> {
  return new Promise<void>(resolve => setTimeout(resolve, 0));
}

describe('LocaleService', () => {
  let translate: FakeTranslateService;
  let httpMock: HttpTestingController;
  let originalLang: string;
  let originalDir: string;

  beforeEach(() => {
    originalLang = document.documentElement.lang;
    originalDir = document.documentElement.dir;

    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    translate = new FakeTranslateService();

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{ provide: TranslateService, useValue: translate }],
    });

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    document.documentElement.lang = originalLang;
    document.documentElement.dir = originalDir;
    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    httpMock.verify();
  });

  /** Creates the service and answers the registry request. */
  async function create(languages: Language[] = REGISTRY): Promise<LocaleService> {
    const service = TestBed.inject(LocaleService);
    httpMock.expectOne(REGISTRY_URL).flush({ default: 'en', languages });

    await flushAsync();

    return service;
  }

  it('starts with the english fallback before the registry arrived', () => {
    const service = TestBed.inject(LocaleService);

    expect(service.languages.map(language => language.code)).toEqual(['en', 'ru']);
    expect(service.getCurrentLanguage()).toBe(DEFAULT_LANGUAGE);
    expect(translate.setDefaultLang).toHaveBeenCalledWith('en');

    httpMock.expectOne(REGISTRY_URL).flush({ default: 'en', languages: REGISTRY });
  });

  it('reads the registry and offers every language it contains', async () => {
    const service = await create();

    expect(service.languages.map(language => language.code)).toEqual([
      'en', 'ru', 'de', 'pt-BR', 'zh-CN', 'ar', 'fa',
    ]);
    expect(translate.addedLangs[translate.addedLangs.length - 1]).toEqual([
      'en', 'ru', 'de', 'pt-BR', 'zh-CN', 'ar', 'fa',
    ]);
    expect(service.languages.filter(language => language.dir === 'rtl').map(language => language.code))
      .toEqual(['ar', 'fa']);
  });

  it('uses the language of the browser when nothing is stored', async () => {
    translate.browserCultureLang = 'de-AT';
    translate.browserLang = 'de';

    const service = await create();

    expect(service.getCurrentLanguage()).toBe('de');
  });

  it('prefers the stored language over the browser language', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'ar');
    translate.browserCultureLang = 'de-AT';

    const service = await create();

    expect(service.getCurrentLanguage()).toBe('ar');
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    // the stored language is the boot language, so nothing has to be reloaded
    expect(translate.used[translate.used.length - 1]).toBe('ar');
  });

  it('falls back to english for an unknown browser language', async () => {
    translate.browserCultureLang = 'xx-YY';
    translate.browserLang = 'xx';

    const service = await create();

    expect(service.getCurrentLanguage()).toBe('en');
  });

  it('switches the language, stores it and marks the UI as stale', async () => {
    const service = await create();

    const needsReload: boolean[] = [];
    service.needsReload.subscribe(value => needsReload.push(value));

    service.setLanguage('ru');

    expect(service.getCurrentLanguage()).toBe('ru');
    expect(translate.used).toContain('ru');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('ru');
    expect(document.documentElement.lang).toBe('ru');
    expect(document.documentElement.dir).toBe('ltr');
    expect(needsReload).toEqual([false, true]);
  });

  it('sets the document direction for right to left languages', async () => {
    const service = await create();

    service.setLanguage('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');

    service.setLanguage('fa');
    expect(document.documentElement.dir).toBe('rtl');

    service.setLanguage('de');
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('does not ask for a reload when the boot language is selected again', async () => {
    const service = await create();

    const needsReload: boolean[] = [];
    service.needsReload.subscribe(value => needsReload.push(value));

    service.setLanguage('ru');
    service.setLanguage('en');

    expect(service.getCurrentLanguage()).toBe('en');
    expect(needsReload).toEqual([false, true, false]);
  });

  it('ignores languages that are not part of the registry', async () => {
    const service = await create();

    service.setLanguage('xx');

    expect(service.getCurrentLanguage()).toBe('en');
    expect(translate.used).not.toContain('xx');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
  });

  it('matches full codes and reports unsupported ones', async () => {
    const service = await create();

    expect(service.isSupported('en')).toBeTrue();
    expect(service.isSupported('pt-br')).toBeTrue();
    expect(service.isSupported('de-AT')).toBeTrue();
    expect(service.isSupported('zh')).toBeTrue();
    expect(service.isSupported('xx')).toBeFalse();
    expect(service.isSupported('')).toBeFalse();

    expect(service.getLanguageByCode('de-AT')!.code).toBe('de');
    expect(service.getLanguageByCode('pt-br')!.code).toBe('pt-BR');
    expect(service.getLanguageByCode('zh')!.code).toBe('zh-CN');
    expect(service.getLanguageByCode('xx')).toBeUndefined();
  });

  it('returns the stored language only if it is a string', async () => {
    const service = await create();

    expect(service.getStoredLanguage()).toBeUndefined();

    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'pl');
    expect(service.getStoredLanguage()).toBe('pl');
  });

  it('keeps the en/ru fallback if the registry can not be loaded', async () => {
    const service = TestBed.inject(LocaleService);

    httpMock
      .expectOne(REGISTRY_URL)
      .flush('not found', { status: 404, statusText: 'Not Found' });

    await flushAsync();

    expect(service.languages.map(language => language.code)).toEqual(['en', 'ru']);
    expect(service.isSupported('en')).toBeTrue();
    expect(service.isSupported('ru')).toBeTrue();
    expect(service.isSupported('de')).toBeFalse();
    expect(service.getCurrentLanguage()).toBe('en');
  });
});
