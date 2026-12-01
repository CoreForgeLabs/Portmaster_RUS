import { PluralForm, pluralForm } from './plural-form';

/**
 * Maps a list of counts to the plural categories the helper returned.
 * Table driven so that the CLDR rules of every supported language are
 * documented in one place.
 */
function forms(lang: string | null | undefined, counts: number[]): PluralForm[] {
  return counts.map(count => pluralForm(count, lang));
}

describe('pluralForm', () => {
  describe('english', () => {
    it('uses "one" only for exactly 1', () => {
      expect(forms('en', [0, 1, 2, 4, 11, 21, 101])).toEqual([
        'other', 'one', 'other', 'other', 'other', 'other', 'other',
      ]);
    });

    it('falls back to english when no language is given', () => {
      expect(pluralForm(1)).toBe('one');
      expect(pluralForm(1, undefined)).toBe('one');
      expect(pluralForm(1, null)).toBe('one');
      expect(pluralForm(2, null)).toBe('other');
      expect(pluralForm(0)).toBe('other');
    });
  });

  describe('russian', () => {
    it('uses "one" for 1, 21, 31 and 101', () => {
      expect(forms('ru', [1, 21, 31, 101, 1001])).toEqual([
        'one', 'one', 'one', 'one', 'one',
      ]);
    });

    it('uses "few" for 2-4, 22-24 and 102-104', () => {
      expect(forms('ru', [2, 3, 4, 22, 23, 24, 102, 104])).toEqual([
        'few', 'few', 'few', 'few', 'few', 'few', 'few', 'few',
      ]);
    });

    it('uses "many" for 0, 5-20, 25-30, 100 and 111', () => {
      expect(forms('ru', [0, 5, 7, 11, 12, 14, 20, 25, 30, 100, 111, 112, 105])).toEqual([
        'many', 'many', 'many', 'many', 'many', 'many', 'many', 'many',
        'many', 'many', 'many', 'many', 'many',
      ]);
    });

    it('uses "other" for fractions', () => {
      expect(forms('ru', [1.5, 2.5])).toEqual(['other', 'other']);
    });

    it('covers the boundaries 1, 2, 4, 5, 11, 21, 22, 25, 101 and 111', () => {
      expect(forms('ru', [1, 2, 4, 5, 11, 21, 22, 25, 101, 111])).toEqual([
        'one', 'few', 'few', 'many', 'many', 'one', 'few', 'many', 'one', 'many',
      ]);
    });

    it('behaves like russian for ukrainian', () => {
      expect(forms('uk', [1, 2, 5, 11, 21, 22, 25, 101, 111])).toEqual([
        'one', 'few', 'many', 'many', 'one', 'few', 'many', 'one', 'many',
      ]);
    });
  });

  describe('polish', () => {
    it('distinguishes one / few / many', () => {
      expect(forms('pl', [1, 2, 4, 5, 11, 12, 22, 25, 101, 102, 111])).toEqual([
        'one', 'few', 'few', 'many', 'many', 'many', 'few', 'many',
        'many', 'few', 'many',
      ]);
    });
  });

  describe('czech', () => {
    it('uses one / few / other and many only for fractions', () => {
      expect(forms('cs', [1, 2, 3, 4, 5, 11, 21, 101])).toEqual([
        'one', 'few', 'few', 'few', 'other', 'other', 'other', 'other',
      ]);
      expect(forms('cs', [1.5])).toEqual(['many']);
    });
  });

  describe('arabic', () => {
    it('maps zero and two to "other" and keeps few and many', () => {
      expect(forms('ar', [0, 1, 2, 3, 10, 11, 99, 100, 104])).toEqual([
        'other', 'one', 'other', 'few', 'few', 'many', 'many', 'other', 'few',
      ]);
    });
  });

  describe('defensive behaviour', () => {
    it('never returns a category outside the PluralForm union', () => {
      const counts = [0, 1, 2, 3, 4, 5, 11, 21, 100, 101, 1.5];
      const allowed: PluralForm[] = ['one', 'few', 'many', 'other'];

      for (const lang of ['en', 'ru', 'uk', 'pl', 'cs', 'ar', 'fa']) {
        for (const form of forms(lang, counts)) {
          expect(allowed).toContain(form);
        }
      }
    });

    it('does not throw for a malformed language tag', () => {
      expect(() => pluralForm(1, '!!not a language!!')).not.toThrow();
      expect(pluralForm(3, '!!not a language!!')).toBe('other');
    });

    it('falls back to the naive rule when Intl.PluralRules is missing', () => {
      const intl: any = Intl;
      const original = intl.PluralRules;
      let result: PluralForm[];

      try {
        intl.PluralRules = undefined;
        result = [pluralForm(1, 'ru'), pluralForm(2, 'ru'), pluralForm(5, 'ru')];
      } finally {
        intl.PluralRules = original;
      }

      expect(result!).toEqual(['one', 'other', 'other']);
      // the real implementation is restored and used again
      expect(pluralForm(2, 'ru')).toBe('few');
    });
  });
});
