import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof en };
  }
}

// English only for now. French and Arabic go live after an inspector has read them (docs/SPEC.md, K).
// "?lng=ar" already mirrors the page, with English texts, so the right-to-left layout is tested from the start.
const lng = new URLSearchParams(location.search).get('lng') === 'ar' ? 'ar' : 'en';
// Asked by name: without Arabic texts i18next would answer for the English fallback.
export const direction = i18n.dir(lng);

void i18n.use(initReactI18next).init({
  lng,
  fallbackLng: 'en',
  resources: { en: { translation: en } },
  interpolation: { escapeValue: false },
});
document.documentElement.lang = lng === 'ar' ? 'ar' : 'en';
document.documentElement.dir = direction;

export default i18n;
