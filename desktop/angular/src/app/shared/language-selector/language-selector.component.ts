import { Component, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subject, takeUntil } from 'rxjs';
import { LocaleService, Language } from '../../services';

/**
 * Селектор языка интерфейса.
 *
 * Список языков берётся из реестра (`assets/data/i18n/languages.json`), поэтому
 * новый язык появляется здесь сразу после того, как для него появился словарь.
 *
 * Строки интерфейса переключаются мгновенно. Форматирование дат и подсказки
 * (helptexts) задаются при загрузке приложения, поэтому после смены языка
 * показывается кнопка «перезагрузить», чтобы применить их полностью.
 */
@Component({
  selector: 'app-language-selector',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  template: `
    <div class="language-selector flex items-center gap-1">
      <select
        (change)="onLanguageChange($event)"
        [attr.aria-label]="'nav.language' | translate"
        [title]="currentTitle"
        class="px-2 py-1 text-xs bg-gray-300 border-none rounded-md cursor-pointer text-secondary hover:bg-gray-400 focus:outline-none focus:ring-1 focus:ring-blue"
      >
        <option
          *ngFor="let lang of languages"
          [value]="lang.code"
          [selected]="lang.code === currentLang"
        >
          {{ optionLabel(lang) }}
        </option>
      </select>

      <button
        *ngIf="needsReload"
        type="button"
        (click)="reload()"
        [title]="'common.reloadToApplyLanguage' | translate"
        class="px-2 py-1 text-xs rounded-md bg-gray-300 text-secondary hover:bg-gray-400 focus:outline-none focus:ring-1 focus:ring-blue"
      >
        <span aria-hidden="true" class="me-1">&#8635;</span>
        {{ 'common.reload' | translate }}
      </button>
    </div>
  `,
  styles: [`
    .language-selector select {
      appearance: none;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' fill='%239ca3af' viewBox='0 0 16 16'%3E%3Cpath d='M7.247 11.14 2.451 5.658C1.885 5.013 2.345 4 3.204 4h9.592a1 1 0 0 1 .753 1.659l-4.796 5.48a1 1 0 0 1-1.506 0z'/%3E%3C/svg%3E");
      background-repeat: no-repeat;
      background-position: right 0.5rem center;
      padding-inline-end: 1.75rem;
    }

    :host-context([dir='rtl']) .language-selector select {
      background-position: left 0.5rem center;
    }
  `]
})
export class LanguageSelectorComponent implements OnDestroy {
  languages: Language[] = [];
  currentLang = 'en';
  needsReload = false;
  currentTitle = '';

  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly localeService: LocaleService,
    private readonly translate: TranslateService,
  ) {
    this.languages = this.localeService.languages;
    this.currentLang = this.localeService.getCurrentLanguage();
    this.currentTitle = this.titleFor(this.currentLang);

    this.localeService.availableLanguages$
      .pipe(takeUntil(this.destroy$))
      .subscribe(languages => {
        this.languages = languages;
        this.currentTitle = this.titleFor(this.currentLang);
      });

    this.localeService.currentLanguage$
      .pipe(takeUntil(this.destroy$))
      .subscribe(lang => {
        this.currentLang = lang;
        this.currentTitle = this.titleFor(lang);
      });

    this.localeService.needsReload
      .pipe(takeUntil(this.destroy$))
      .subscribe(needsReload => {
        this.needsReload = needsReload;
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onLanguageChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.localeService.setLanguage(select.value);
  }

  reload(): void {
    this.localeService.reloadUi();
  }

  /**
   * Подпись пункта списка. Самоназвание — главное, но для письменностей, которые читатель
   * может не узнать («日本語», «한국어», «हिन्दी»), рядом даём английское имя. Латиницу и
   * кириллицу не трогаем: «Deutsch (German)» и «Русский (Russian)» только удлиняют список.
   */
  optionLabel(language: Language): string {
    const native = language.nativeName || language.code;
    // Латиница и кириллица — узнаваемые для нашей аудитории; остальным нужен суффикс.
    const readable = /[A-Za-z]/.test(native) || /[\u0400-\u04FF]/.test(native);
    if (readable || !language.englishName || language.englishName === native) {
      return native;
    }
    return native + ' (' + language.englishName + ')';
  }

  /** Подсказка: самоназвание + английское имя + покрытие перевода. */
  private titleFor(code: string): string {
    const language = this.languages.find(l => l.code === code);
    if (!language) {
      return code;
    }

    const parts = [language.nativeName];
    if (language.englishName && language.englishName !== language.nativeName) {
      parts.push(language.englishName);
    }
    if (typeof language.coverage === 'number' && language.coverage < 95) {
      parts.push(this.translate.instant('nav.translationCoverage', { percent: language.coverage }));
    }
    return parts.join(' — ');
  }
}
