/**
 * Internationalization module for static bilingual pages (/ and /en/).
 * Reads the authoritative locale from <html lang="..."> so static HTML
 * remains untouched for crawlers while runtime UI copy stays localized.
 */

import esTranslations from "../i18n/es.json";
import enTranslations from "../i18n/en.json";

export const LOCALE = {
  ES: "es",
  EN: "en",
} as const;

export type Locale = (typeof LOCALE)[keyof typeof LOCALE];

export type Translations = Record<string, string>;

const TRANSLATIONS: Record<Locale, Translations> = {
  [LOCALE.ES]: esTranslations as Translations,
  [LOCALE.EN]: enTranslations as Translations,
};

let currentLocale: Locale = LOCALE.ES;

function detectDocumentLocale(): Locale {
  const docLang = document.documentElement.lang.toLowerCase();
  if (docLang.startsWith(LOCALE.EN)) {
    return LOCALE.EN;
  }
  return LOCALE.ES;
}

export function getLocale(): Locale {
  return currentLocale;
}

export function t(key: string, fallback?: string): string {
  const translations = TRANSLATIONS[currentLocale];
  if (translations && translations[key]) {
    return translations[key];
  }
  return fallback || key;
}

export function initI18n(): void {
  currentLocale = detectDocumentLocale();
}
