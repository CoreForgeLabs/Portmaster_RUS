import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'timeAgo',
  pure: true
})
export class TimeAgoPipe implements PipeTransform {
  transform(value: number | Date | string, ticker?: any): string {
    return timeAgo(value);
  }
}

/**
 * Thresholds (in seconds) of the old, hand-rolled formatter. They are
 * still exported for backwards compatibility and drive the unit selection
 * below.
 */
export const timeCeilings = [
  { ceiling: 1, text: "" },
  { ceiling: 60, text: "sec" },
  { ceiling: 3600, text: "min" },
  { ceiling: 86400, text: "hour" },
  { ceiling: 2629744, text: "day" },
  { ceiling: 31556926, text: "month" },
  { ceiling: Infinity, text: "year" }
]

type RelativeTimeUnit = 'second' | 'minute' | 'hour' | 'day' | 'month' | 'year';
type RelativeTimeNumeric = 'always' | 'auto';

/**
 * Structural subset of the `Intl.RelativeTimeFormat` API.
 *
 * The project is compiled against lib "es2018", which does not ship the type
 * declarations for `Intl.RelativeTimeFormat` (those were added in
 * lib.es2020.intl). Instead of widening the global `lib` setting we type the
 * constructor structurally - this also keeps the runtime feature check below
 * possible. WebView2 (Chromium) provides the implementation including the
 * Russian locale data.
 */
interface RelativeTimeFormatter {
  format(value: number, unit: RelativeTimeUnit): string;
}

interface RelativeTimeFormatConstructor {
  new (locales?: string | string[], options?: { numeric?: RelativeTimeNumeric }): RelativeTimeFormatter;
}

const RelativeTimeFormat = (Intl as any).RelativeTimeFormat as RelativeTimeFormatConstructor | undefined;

/** Cache of formatters, keyed by the language tag. */
const formatterCache = new Map<string, { always: RelativeTimeFormatter, auto: RelativeTimeFormatter } | null>();

/**
 * Returns the language tag of the currently selected UI language.
 *
 * `LocaleService` sets `document.documentElement.lang` whenever the language
 * is initialized or changed. Between the boot of the app and the creation of
 * the LocaleService we fall back to the persisted language selection so that
 * relative timestamps are localized from the very first render.
 */
export function currentLanguage(): string {
  if (typeof document !== 'undefined' && !!document.documentElement && !!document.documentElement.lang) {
    return document.documentElement.lang;
  }

  try {
    const stored = localStorage.getItem('portmaster-language');
    if (!!stored) {
      return stored;
    }
  } catch (err) {
    // localStorage may be unavailable, ignore and use the default.
  }

  return 'en';
}

/** Returns a formatter for `locale`, or null if Intl does not support it. */
function getFormatter(locale: string, numeric: RelativeTimeNumeric): RelativeTimeFormatter | null {
  if (!RelativeTimeFormat) {
    return null;
  }

  if (!formatterCache.has(locale)) {
    try {
      formatterCache.set(locale, {
        always: new RelativeTimeFormat(locale, { numeric: 'always' }),
        auto: new RelativeTimeFormat(locale, { numeric: 'auto' }),
      });
    } catch (err) {
      // Invalid/unsupported language tag - never break the UI because of this.
      formatterCache.set(locale, null);
    }
  }

  const entry = formatterCache.get(locale);
  if (!entry) {
    return null;
  }

  return numeric === 'always' ? entry.always : entry.auto;
}

/** English fallback if `Intl.RelativeTimeFormat` is not available at all. */
function fallbackFormat(amount: number, unit: RelativeTimeUnit, inThePast: boolean): string {
  const text = amount === 1 ? unit : unit + 's';
  return inThePast ? `${amount} ${text} ago` : `in ${amount} ${text}`;
}

/**
 * Formats `value` as a relative timestamp in the currently selected UI
 * language, e.g. "2 days ago" or (in Russian) "2 дня назад".
 *
 * @param value A unix timestamp (seconds), a Date or a date string.
 */
export function timeAgo(value: number | Date | string): string {
  let timestamp: number;

  if (typeof value === 'string') {
    timestamp = new Date(value).valueOf() / 1000;
  } else if (value instanceof Date) {
    timestamp = value.valueOf() / 1000;
  } else {
    timestamp = value;
  }

  if (!isFinite(timestamp)) {
    return '';
  }

  const locale = currentLanguage();
  const diffInSeconds = Math.floor((new Date()).valueOf() / 1000 - timestamp);
  const inThePast = diffInSeconds >= 0;
  const absDiff = Math.abs(diffInSeconds);

  // Less than a second: "now" / "сейчас".
  if (absDiff < 1) {
    const nowFormatter = getFormatter(locale, 'auto');
    if (!!nowFormatter) {
      return nowFormatter.format(0, 'second');
    }
  }

  let amount: number;
  let unit: RelativeTimeUnit;

  if (absDiff < 60) {
    amount = Math.max(absDiff, 1);
    unit = 'second';
  } else if (absDiff < 3600) {
    amount = Math.floor(absDiff / 60);
    unit = 'minute';
  } else if (absDiff < 86400) {
    amount = Math.floor(absDiff / 3600);
    unit = 'hour';
  } else if (absDiff < 2629744) {
    amount = Math.floor(absDiff / 86400);
    unit = 'day';
  } else if (absDiff < 31556926) {
    amount = Math.floor(absDiff / 2629744);
    unit = 'month';
  } else {
    amount = Math.floor(absDiff / 31556926);
    unit = 'year';
  }

  // numeric: 'always' keeps the output uniform ("2 дня назад" instead of
  // "позавчера") which matches the previous wording of the pipe.
  const formatter = getFormatter(locale, 'always');
  if (!formatter) {
    return fallbackFormat(amount, unit, inThePast);
  }

  return formatter.format(inThePast ? -amount : amount, unit);
}
