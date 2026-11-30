import { TranslateService } from '@ngx-translate/core';

/**
 * Normalizes an English label of the Portmaster core (e.g. a settings category
 * or a possible value of a setting) into a stable i18n key segment.
 *
 * Examples:
 *   "Plain VPN Mode"    -> "plain_vpn_mode"
 *   "24h DD-MM-YYYY"    -> "24h_dd_mm_yyyy"
 *   "DNS Filtering"     -> "dns_filtering"
 */
export function normalizeI18nKeySegment(label: string): string {
  return (label || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Looks up `key` and returns `fallback` if there is no translation for it.
 *
 * `TranslateService.instant()` returns the key itself if no translation was
 * found, which is what we use to detect a missing translation here.
 */
export function translateOrDefault(translate: TranslateService | null | undefined, key: string, fallback: string): string {
  if (!translate) {
    return fallback;
  }

  const translated = translate.instant(key);
  return !!translated && translated !== key ? translated : fallback;
}
