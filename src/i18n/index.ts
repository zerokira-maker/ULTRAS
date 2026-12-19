/**
 * i18next setup. Italian is the source language (sez. 26.1); English mirrors
 * the same keys (enforced by tests/i18n.test.ts).
 * Interpolation uses single braces, as in CLAUDE.md templates: "{member}".
 */
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import it from './it.json';
import en from './en.json';

export const LANGUAGES = ['it', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'it';

export const resources = {
  it: { translation: it },
  en: { translation: en },
} as const;

export async function initI18n(language: Language = DEFAULT_LANGUAGE): Promise<typeof i18next> {
  await i18next.use(initReactI18next).init({
    resources,
    lng: language,
    fallbackLng: DEFAULT_LANGUAGE,
    interpolation: { prefix: '{', suffix: '}', escapeValue: false },
    returnNull: false,
  });
  return i18next;
}

export default i18next;
