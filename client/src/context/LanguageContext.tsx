import React, { createContext, useContext, useEffect, useState } from 'react';
import { fmtMoneyBilingual, fmtNumBilingual, trTerm } from '../lib/i18n.ts';

export type AppLang = 'ar' | 'en';

interface LanguageContextValue {
  lang: AppLang;
  isRtl: boolean;
  setLang: (next: AppLang) => void;
  toggleLang: () => void;
  t: (ar: string, en: string) => string;
  tr: (val: string | null | undefined) => string;
  fmtMoney: (n: number | null | undefined) => string;
  fmtNum: (n: number | null | undefined) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(() => {
    try {
      const saved = localStorage.getItem('re01_lang');
      return saved === 'en' ? 'en' : 'ar';
    } catch {
      return 'ar';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('lang', lang);
    root.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    document.title =
      lang === 'en'
        ? 'Raqeeb Real Estate Valuation (RE-01) — Ministry of Finance (G2G)'
        : 'منظومة رقيب للتقييم العقاري — RE-01 | منصة وزارة المالية';
    try {
      localStorage.setItem('re01_lang', lang);
    } catch {
      // ignore storage restrictions
    }
  }, [lang]);

  const setLang = (next: AppLang) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'ar' ? 'en' : 'ar'));
  const t = (ar: string, en: string) => (lang === 'en' ? en : ar);
  const tr = (val: string | null | undefined) => trTerm(val, lang);
  const fmtMoney = (n: number | null | undefined) => fmtMoneyBilingual(n, lang);
  const fmtNum = (n: number | null | undefined) => fmtNumBilingual(n, lang);

  return (
    <LanguageContext.Provider value={{ lang, isRtl: lang === 'ar', setLang, toggleLang, t, tr, fmtMoney, fmtNum }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
