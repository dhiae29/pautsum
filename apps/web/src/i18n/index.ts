import { setNumberLanguage } from '@ultrasim/core';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof en };
  }
}

export const LANGUAGES = { en: 'English', fr: 'Français', ar: 'العربية' } as const;
export type Language = keyof typeof LANGUAGES;
const isLanguage = (l: string | null): l is Language => l !== null && Object.hasOwn(LANGUAGES, l);

const PAGE = 'ultrasim-language';
const REPORT = 'ultrasim-report-language';
const kept = (key: string) => {
  try {
    const l = localStorage.getItem(key);
    return isLanguage(l) ? l : null;
  } catch {
    return null;
  }
};
const keep = (key: string, language: string) => {
  try {
    localStorage.setItem(key, language);
  } catch {
    // Without storage the choice holds for this page only.
  }
};

const FILES = { fr: () => import('./fr.json'), ar: () => import('./ar.json') };
/** Brings the texts of a language in. English is always there. */
export async function loadLanguage(language: Language) {
  if (language !== 'en' && !i18n.hasResourceBundle(language, 'translation'))
    i18n.addResourceBundle(language, 'translation', (await FILES[language]()).default);
}

const address = new URLSearchParams(location.search);
const asked = address.get('lng');
const first = (isLanguage(asked) ? asked : kept(PAGE)) ?? 'en';
void i18n.use(initReactI18next).init({
  lng: 'en',
  fallbackLng: 'en',
  resources: { en: { translation: en } },
  interpolation: { escapeValue: false },
});

/** The language of the page. It stays English when the texts cannot be loaded. */
let language: Language = 'en';
try {
  await loadLanguage(first);
  await i18n.changeLanguage(first);
  language = first;
} catch {
  // Offline before the texts were ever here.
}
export { language };
setNumberLanguage(language);

/** "?dir=rtl" mirrors the page with English texts, to test the layout. */
export const directionOf = (l: Language): 'ltr' | 'rtl' => (l === 'ar' ? 'rtl' : 'ltr');
export const direction = address.get('dir') === 'rtl' ? 'rtl' : directionOf(language);
document.documentElement.lang = language;
document.documentElement.dir = direction;

/** Some texts are made once, at the start, so another language starts the page anew. */
export function setLanguage(next: Language) {
  keep(PAGE, next);
  const url = new URL(location.href);
  url.searchParams.delete('lng');
  if (url.href === location.href) location.reload();
  else location.replace(url);
}

let report = kept(REPORT);
if (report) await loadLanguage(report).catch(() => (report = null));
/** The language of the printed report. Without a choice: that of the page. */
export const reportLanguage = (): Language => report ?? language;
export async function setReportLanguage(next: Language) {
  // The page is printed at once when the browser asks, so the texts must be here before.
  await loadLanguage(next);
  report = next;
  keep(REPORT, next);
}

/** A name or note of the built-in library in this language. Names of the user stay as they are. */
export function named(text: string, l: Language = language): string {
  const names = i18n.getResource(l, 'translation', 'names') as Record<string, string> | undefined;
  return names && Object.hasOwn(names, text) ? (names[text] ?? text) : text;
}

export default i18n;
