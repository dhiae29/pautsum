// Minimal i18n: one JSON file per language, {name} placeholders, RTL by language.
// Volunteers add a language by copying en.json; missing keys fall back to English.
import { signal, computed } from '@preact/signals';
import en from './en.json';
import ar from './ar.json';
import fr from './fr.json';

type Messages = Record<string, string>;
export const LANGUAGES: Record<string, { name: string; dir: 'ltr' | 'rtl'; messages: Messages }> = {
  en: { name: 'English', dir: 'ltr', messages: en },
  fr: { name: 'Français', dir: 'ltr', messages: fr },
  ar: { name: 'العربية', dir: 'rtl', messages: ar },
};

const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
export const write = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };

const initial = read('lang') ?? (navigator.language || 'en').slice(0, 2);
export const lang = signal(LANGUAGES[initial] ? initial : 'en');
export const dir = computed(() => LANGUAGES[lang.value]?.dir ?? 'ltr');

export function t(key: string, vars: Record<string, string | number> = {}): string {
  const s = LANGUAGES[lang.value]?.messages[key] ?? en[key as keyof typeof en] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}

export function setLang(code: string): void {
  if (!LANGUAGES[code]) return;
  lang.value = code;
  write('lang', code);
}

/** Locale-aware number formatting (decimal separator follows the language). */
export const num = (v: number, digits = 2): string =>
  new Intl.NumberFormat(lang.value === 'ar' ? 'ar' : lang.value, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
