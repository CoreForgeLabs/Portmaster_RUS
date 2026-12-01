import { Injectable } from '@angular/core';
import { HelpTexts } from '@safing/ui';
import { LocaleService } from '../services/locale.service';
import { HELPTEXTS, getHelpTextsFor } from '../../i18n/helptexts.generated';

// Подсказки (helptexts) лежат в сгенерированном модуле: язык выбирается по текущей
// локали, отсутствующий язык откатывается на английский. Раньше здесь были два
// статических импорта YAML (en и ru), поэтому подсказки не переводились на другие языки.
export interface LocalizedHelpTexts {
  [lang: string]: HelpTexts<any>;
}

export function getLocalizedHelpTexts(lang: string): HelpTexts<any> {
  return getHelpTextsFor(lang) as unknown as HelpTexts<any>;
}

@Injectable({
  providedIn: 'root'
})
export class LocalizedHelpTextsService {
  constructor(private readonly localeService: LocaleService) {}

  getHelpTexts(): HelpTexts<any> {
    return getLocalizedHelpTexts(this.localeService.getCurrentLanguage());
  }

  getHelpText(key: string): any {
    const texts = this.getHelpTexts();
    return texts[key];
  }

  /** Языки, для которых есть словарь подсказок. */
  get availableLanguages(): string[] {
    return Object.keys(HELPTEXTS);
  }
}

// Factory function for providing help texts based on current language
export function helpTextsFactory(localeService: LocaleService): HelpTexts<any> {
  return getLocalizedHelpTexts(localeService.getCurrentLanguage());
}
