import type { LanguageCode } from '../types';

/**
 * The languages Guiderr speaks. Shared by the app and the server, so it has no other imports.
 *
 * English (US) is English (UK) with American dates, spelling and US cinema dates and streaming services.
 * It has no texts of its own: it uses the English ones, except where a dictionary gives it a different word.
 */
export const LANGUAGE_CODES: LanguageCode[] = ['en', 'en-US', 'no', 'sv', 'da', 'fi', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'pl'];

/** Languages with texts of their own. */
export type TextLanguage = Exclude<LanguageCode, 'en-US'>;

/** The language whose texts a language uses. */
export function textLanguage(lang: LanguageCode): TextLanguage {
  return lang === 'en-US' ? 'en' : lang;
}

export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === 'string' && (LANGUAGE_CODES as string[]).includes(value);
}

/** Locale for dates and numbers. */
export const LOCALES: Record<LanguageCode, string> = {
  en: 'en-GB',
  'en-US': 'en-US',
  no: 'nb-NO',
  sv: 'sv-SE',
  da: 'da-DK',
  fi: 'fi-FI',
  de: 'de-DE',
  fr: 'fr-FR',
  es: 'es-ES',
  it: 'it-IT',
  pt: 'pt-BR',
  nl: 'nl-NL',
  pl: 'pl-PL',
};

/**
 * A language from a code such as "de", "pt-BR", "en_US.UTF-8" or "nb_NO" (the installer's choice or a
 * system locale). Null when Guiderr does not speak it.
 */
export function parseLanguage(value: string | null | undefined): LanguageCode | null {
  const tag = String(value || '')
    .trim()
    .split('.')[0]
    .replace('_', '-');
  if (!tag) return null;
  if (isLanguageCode(tag)) return tag;
  const [base, region = ''] = tag.toLowerCase().split('-');
  if (base === 'en') return region === 'us' ? 'en-US' : 'en';
  if (base === 'nb' || base === 'nn') return 'no';
  return isLanguageCode(base) ? base : null;
}
