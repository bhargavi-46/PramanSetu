import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { en, type Dict, type TKey } from './en';
import { te } from './te';
import { hi } from './hi';
import { ta } from './ta';
import { kn } from './kn';
import { bn } from './bn';
import { mr } from './mr';

export type Lang = 'en' | 'te' | 'hi' | 'ta' | 'kn' | 'bn' | 'mr';
export type { TKey };

export const LANGS: { code: Lang; native: string; english: string; bcp47: string }[] = [
  { code: 'en', native: 'English', english: 'English', bcp47: 'en-IN' },
  { code: 'te', native: 'తెలుగు', english: 'Telugu', bcp47: 'te-IN' },
  { code: 'hi', native: 'हिन्दी', english: 'Hindi', bcp47: 'hi-IN' },
  { code: 'ta', native: 'தமிழ்', english: 'Tamil', bcp47: 'ta-IN' },
  { code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada', bcp47: 'kn-IN' },
  { code: 'bn', native: 'বাংলা', english: 'Bengali', bcp47: 'bn-IN' },
  { code: 'mr', native: 'मराठी', english: 'Marathi', bcp47: 'mr-IN' },
];

const DICTS: Record<Lang, Dict> = { en, te, hi, ta, kn, bn, mr };

export const bcp47 = (l: Lang) => LANGS.find((x) => x.code === l)?.bcp47 ?? 'en-IN';
export const langName = (l: string) => LANGS.find((x) => x.code === l)?.native ?? l;

export type Params = Record<string, string | number>;

export function translate(lang: Lang, key: TKey, params?: Params): string {
  const s: string = DICTS[lang]?.[key] ?? en[key] ?? key;
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

type Ctx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: TKey, params?: Params) => string;
  /** Translate a dynamic key such as `status.${c.status}`; unknown keys fall back to the raw value. */
  tx: (key: string, params?: Params) => string;
  num: (n: number, digits?: number) => string;
  time: (iso: string | number | Date) => string;
};

const I18nContext = createContext<Ctx | null>(null);
const STORAGE = 'pramansetu.lang';

function initialLang(): Lang {
  const saved = localStorage.getItem(STORAGE) as Lang | null;
  if (saved && saved in DICTS) return saved;
  const nav = navigator.language?.slice(0, 2) as Lang;
  return nav in DICTS ? nav : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem(STORAGE, lang);
  }, [lang]);

  const setLang = useCallback((l: Lang) => setLangState(l), []);
  const value = useMemo<Ctx>(() => {
    const loc = bcp47(lang);
    const nf = new Intl.NumberFormat(loc);
    return {
      lang,
      setLang,
      t: (key, params) => translate(lang, key, params),
      tx: (key, params) => (key in en ? translate(lang, key as TKey, params) : key.split('.').pop() ?? key),
      num: (n, digits = 0) => new Intl.NumberFormat(loc, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n) || nf.format(n),
      time: (iso) => new Intl.DateTimeFormat(loc, { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }).format(new Date(iso)),
    };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const v = useContext(I18nContext);
  if (!v) throw new Error('useI18n outside provider');
  return v;
}
