import { TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { Language, LocaleService } from '../../services';
import { LanguageSelectorComponent } from './language-selector.component';

/**
 * The language registry as it is generated into
 * "assets/i18n/languages.json" (22 languages, "ar" and "fa" are right to left).
 */
const REGISTRY: Language[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr', coverage: 100 },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', dir: 'ltr', coverage: 99 },
  { code: 'uk', nativeName: 'Українська', englishName: 'Ukrainian', dir: 'ltr', coverage: 99 },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', dir: 'ltr', coverage: 95 },
  { code: 'fr', nativeName: 'Français', englishName: 'French', dir: 'ltr', coverage: 98 },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', dir: 'ltr', coverage: 98 },
  { code: 'pt-BR', nativeName: 'Português (Brasil)', englishName: 'Portuguese (Brazil)', dir: 'ltr', coverage: 98 },
  { code: 'it', nativeName: 'Italiano', englishName: 'Italian', dir: 'ltr', coverage: 96 },
  { code: 'pl', nativeName: 'Polski', englishName: 'Polish', dir: 'ltr', coverage: 97 },
  { code: 'cs', nativeName: 'Čeština', englishName: 'Czech', dir: 'ltr', coverage: 98 },
  { code: 'nl', nativeName: 'Nederlands', englishName: 'Dutch', dir: 'ltr', coverage: 96 },
  { code: 'sv', nativeName: 'Svenska', englishName: 'Swedish', dir: 'ltr', coverage: 96 },
  { code: 'ro', nativeName: 'Română', englishName: 'Romanian', dir: 'ltr', coverage: 97 },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', dir: 'ltr', coverage: 99 },
  { code: 'zh-CN', nativeName: '简体中文', englishName: 'Chinese (Simplified)', dir: 'ltr', coverage: 99 },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', dir: 'ltr', coverage: 98 },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', dir: 'ltr', coverage: 98 },
  { code: 'id', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', dir: 'ltr', coverage: 96 },
  { code: 'vi', nativeName: 'Tiếng Việt', englishName: 'Vietnamese', dir: 'ltr', coverage: 98 },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', dir: 'ltr', coverage: 100 },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl', coverage: 98 },
  { code: 'fa', nativeName: 'فارسی', englishName: 'Persian', dir: 'rtl', coverage: 98 },
];

/** Minimal replacement for the real LocaleService. */
class FakeLocaleService {
  languages: Language[] = REGISTRY.map(language => ({ ...language }));

  readonly availableLanguages$ = new BehaviorSubject<Language[]>(this.languages);

  readonly currentLanguage$ = new BehaviorSubject<string>('ru');

  readonly needsReload = new BehaviorSubject<boolean>(false);

  readonly setLanguage = jasmine.createSpy('setLanguage');

  readonly reloadUi = jasmine.createSpy('reloadUi');

  getCurrentLanguage(): string {
    return this.currentLanguage$.value;
  }
}

function codesOf(languages: Language[]): string[] {
  return languages.map(language => language.code);
}

describe('LanguageSelectorComponent', () => {
  let fake: FakeLocaleService;
  let component: LanguageSelectorComponent;
  let fixture: any;

  function select(): HTMLSelectElement {
    return fixture.nativeElement.querySelector('select');
  }

  function reloadButton(): HTMLButtonElement | null {
    return fixture.nativeElement.querySelector('button');
  }

  beforeEach(async () => {
    fake = new FakeLocaleService();

    await TestBed.configureTestingModule({
      imports: [LanguageSelectorComponent, TranslateModule.forRoot()],
      providers: [{ provide: LocaleService, useValue: fake }],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setDefaultLang('en');
    translate.setTranslation('en', {
      'nav.language': 'Language',
      'nav.translationCoverage': '{{percent}}% translated',
      'common.reload': 'Reload',
      'common.reloadToApplyLanguage': 'Reload to apply the new language',
    });
    translate.use('en');

    fixture = TestBed.createComponent(LanguageSelectorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows the 22 languages of the registry', () => {
    expect(component.languages.length).toBe(22);
    expect(codesOf(component.languages)).toEqual(codesOf(REGISTRY));
    expect(select().querySelectorAll('option').length).toBe(22);
  });

  it('knows which languages are written right to left', () => {
    const rtl = component.languages.filter(language => language.dir === 'rtl');

    expect(codesOf(rtl)).toEqual(['ar', 'fa']);
  });

  it('starts with the language the service reports', () => {
    expect(component.currentLang).toBe('ru');

    // the first paint already shows the current language: the <option> elements
    // are marked as selected while they are created, so the select never falls
    // back to the first entry of the registry
    expect(select().value).toBe('ru');
    expect(select().selectedOptions.length).toBe(1);
    expect(select().selectedOptions[0].value).toBe('ru');

    // switching the language keeps the select in sync without extra work
    fake.currentLanguage$.next('de');
    fixture.detectChanges();
    expect(select().value).toBe('de');
    expect(select().selectedOptions[0].value).toBe('de');
  });

  it('does not break for unknown or empty language codes', () => {
    fake.currentLanguage$.next('does-not-exist');
    fixture.detectChanges();
    expect(component.currentLang).toBe('does-not-exist');
    expect(select()).toBeTruthy();
    expect(select().selectedOptions.length).toBeLessThanOrEqual(1);

    fake.currentLanguage$.next('');
    fixture.detectChanges();
    expect(component.currentLang).toBe('');
    expect(select()).toBeTruthy();

    // and it recovers as soon as a registered language is reported again
    fake.currentLanguage$.next('ru');
    fixture.detectChanges();
    expect(select().selectedOptions[0].value).toBe('ru');
  });

  it('saves the language picked in the select', () => {
    const element = select();
    element.value = 'ar';
    element.dispatchEvent(new Event('change'));

    expect(fake.setLanguage).toHaveBeenCalledOnceWith('ar');
  });

  it('saves every language of the registry', () => {
    for (const code of codesOf(REGISTRY)) {
      fake.setLanguage.calls.reset();

      const element = select();
      element.value = code;
      element.dispatchEvent(new Event('change'));

      expect(fake.setLanguage).toHaveBeenCalledOnceWith(code);
    }
  });

  it('follows the current language of the service', () => {
    fake.currentLanguage$.next('de');
    fixture.detectChanges();

    expect(component.currentLang).toBe('de');
    expect(component.currentTitle).toBe('Deutsch — German');
    expect(select().value).toBe('de');
  });

  it('replaces the list when the service reports a new registry', () => {
    fake.availableLanguages$.next(REGISTRY.slice(0, 3));
    fixture.detectChanges();

    expect(component.languages.length).toBe(3);
    expect(select().querySelectorAll('option').length).toBe(3);
  });

  it('offers a reload button only when a reload is needed', () => {
    expect(reloadButton()).toBeNull();

    fake.needsReload.next(true);
    fixture.detectChanges();

    expect(reloadButton()).not.toBeNull();

    reloadButton()?.click();
    expect(fake.reloadUi).toHaveBeenCalledTimes(1);

    fake.needsReload.next(false);
    fixture.detectChanges();

    expect(reloadButton()).toBeNull();
  });

  it('labels the options so that every writing system is recognizable', () => {
    const byCode = (code: string): Language => {
      const language = component.languages.find(candidate => candidate.code === code);
      if (language === undefined) {
        throw new Error('the language ' + code + ' is missing');
      }

      return language;
    };

    // latin and cyrillic names are shown as they are
    expect(component.optionLabel(byCode('en'))).toBe('English');
    expect(component.optionLabel(byCode('ru'))).toBe('Русский');
    expect(component.optionLabel(byCode('de'))).toBe('Deutsch');

    // other writing systems get the english name appended
    expect(component.optionLabel(byCode('ja'))).toBe('日本語 (Japanese)');
    expect(component.optionLabel(byCode('ko'))).toBe('한국어 (Korean)');
    expect(component.optionLabel(byCode('hi'))).toBe('हिन्दी (Hindi)');
    expect(component.optionLabel(byCode('ar'))).toBe('العربية (Arabic)');
    expect(component.optionLabel(byCode('fa'))).toBe('فارسی (Persian)');
  });

  it('does not repeat the english name when it is the native name', () => {
    expect(component.optionLabel({ code: 'xx', nativeName: 'Test', englishName: 'Test' }))
      .toBe('Test');
  });

  it('adds the translation coverage to the title of incomplete languages', () => {
    fake.availableLanguages$.next([
      ...REGISTRY,
      { code: 'xx', nativeName: 'Testish', englishName: 'Testish', dir: 'ltr', coverage: 42 },
    ]);
    fake.currentLanguage$.next('xx');
    fixture.detectChanges();

    expect(component.currentTitle).toBe('Testish — 42% translated');
  });

  it('shows the translation coverage of the current language in the interface language', () => {
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', { 'nav.translationCoverage': '{{percent}} % translated' });

    fake.availableLanguages$.next([
      ...REGISTRY,
      { code: 'xx', nativeName: 'Testish', englishName: 'Testish', dir: 'ltr', coverage: 42 },
    ]);
    fake.currentLanguage$.next('xx');
    fixture.detectChanges();

    // the number and the wording come from the dictionary, not from the component
    expect(component.currentTitle).toBe('Testish — 42 % translated');
  });

  it('stops following the service when it is destroyed', () => {
    fixture.destroy();

    fake.currentLanguage$.next('ja');

    expect(component.currentLang).toBe('ru');
  });
});
