'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { formatDate, formatMonth, formatTaka, toBnDigits, type Lang } from '@batchkhata/shared/client';

const KEY = 'bk_lang';
const listeners = new Set<() => void>();
const read = (): Lang => { try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'bn'; } catch { return 'bn'; } };
export function setLang(l: Lang) { try { localStorage.setItem(KEY, l); } catch { /* private mode */ } listeners.forEach((f) => f()); }

const make = (lang: Lang) => ({
  lang,
  /** Both languages sit side by side in the code, so one can never be forgotten. */
  t: (bn: string, en: string) => (lang === 'bn' ? bn : en),
  n: (x: number | string) => (lang === 'bn' ? toBnDigits(x) : String(x)),
  taka: (paisa: number) => formatTaka(paisa, lang),
  month: (m: string) => formatMonth(m, lang),
  /** Just the name, short enough to stand under a chart. */
  monthShort: (m: string) => { const s = formatMonth(m, lang).split(' ')[0]!; return lang === 'bn' ? s : s.slice(0, 3); },
  date: (d: string) => formatDate(d, lang),
  time: (iso: string) => {
    const d = new Date(new Date(iso).getTime() + 6 * 3600_000).toISOString();
    const h = Number(d.slice(11, 13));
    const s = `${h % 12 || 12}:${d.slice(14, 16)}`;
    return `${formatDate(d.slice(0, 10), lang)}, ${lang === 'bn' ? `${h < 4 ? 'রাত' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত'} ${toBnDigits(s)}` : `${s} ${h < 12 ? 'am' : 'pm'}`}`;
  },
});
export type I18n = ReturnType<typeof make>;
const Ctx = createContext<I18n>(make('bn'));
export const useI18n = () => useContext(Ctx);

export function LangProvider({ children, fixed }: { children: ReactNode; fixed?: Lang }) {
  const stored = useSyncExternalStore(useCallback((f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; }, []), read, () => 'bn' as Lang);
  const lang = fixed ?? stored;
  useEffect(() => { if (!fixed) document.documentElement.lang = lang; }, [lang, fixed]);
  return <Ctx.Provider value={useMemo(() => make(lang), [lang])}>{children}</Ctx.Provider>;
}
