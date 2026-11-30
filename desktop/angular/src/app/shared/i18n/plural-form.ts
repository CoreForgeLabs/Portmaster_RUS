/**
 * Plural category identifiers matching the CLDR plural rules and the key
 * suffixes used in the translation files: "<key>.one", "<key>.few",
 * "<key>.many" and "<key>.other".
 */
export type PluralForm = 'one' | 'few' | 'many' | 'other';

/**
 * Returns the CLDR plural category for \p count in the language \p lang.
 *
 * Russian uses "one" (1, 21, 31 ...), "few" (2-4, 22-24 ...) and "many"
 * (0, 5-20, 25-30 ...). English only distinguishes "one" and "other", so
 * every translated plural key must provide at least ".one" and ".other"
 * (the Russian dictionary additionally provides ".few" and ".many").
 *
 * @param count The number used in the sentence.
 * @param lang The active UI language (e.g. "ru" or "en").
 */
export function pluralForm(count: number, lang?: string | null): PluralForm {
  // Intl.PluralRules may be missing in older runtime/TS lib combinations,
  // so it is accessed defensively instead of relying on the ambient types.
  const PluralRules: any = (Intl as any).PluralRules;

  if (typeof PluralRules === 'function') {
    try {
      const category = new PluralRules(lang || 'en').select(count);
      switch (category) {
        case 'one':
        case 'few':
        case 'many':
          return category;
        default:
          return 'other';
      }
    } catch {
      // fall through to the naive fallback below
    }
  }

  return count === 1 ? 'one' : 'other';
}
