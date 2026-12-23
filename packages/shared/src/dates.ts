import { toBnDigits, type Lang } from './money';
/** All calendar logic is in Bangladesh time (UTC+6, no daylight saving). Dates are "YYYY-MM-DD", months "YYYY-MM". */
export const DHAKA_OFFSET_MS = 6 * 3600_000;
export const DAY_MS = 86_400_000;

export const dhakaDate = (now: Date) => new Date(now.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
export const dhakaMonth = (now: Date) => dhakaDate(now).slice(0, 7);
export const dhakaHour = (now: Date) => new Date(now.getTime() + DHAKA_OFFSET_MS).getUTCHours();
/** Instant when the given Dhaka date starts. */
export const dhakaStart = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) - DHAKA_OFFSET_MS);

export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
export function addMonths(month: string, n: number) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}
export const monthOf = (date: string) => date.slice(0, 7);
export const monthEnd = (month: string) => addDays(`${addMonths(month, 1)}-01`, -1);
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

/** Reminders and notices may go out from 9 am up to, not including, 9 pm. */
export const QUIET = { from: 21, to: 9 } as const;
export const isQuiet = (now: Date) => { const h = dhakaHour(now); return h >= QUIET.from || h < QUIET.to; };
/** `now` when allowed, otherwise the next 9 am in Dhaka. */
export function nextAllowed(now: Date): Date {
  if (!isQuiet(now)) return now;
  const today = dhakaDate(now);
  const day = dhakaHour(now) >= QUIET.from ? addDays(today, 1) : today;
  return new Date(dhakaStart(day).getTime() + QUIET.to * 3600_000);
}

const MONTHS: Record<Lang, string[]> = {
  bn: ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
export function formatMonth(month: string, lang: Lang) {
  const s = `${MONTHS[lang][Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
  return lang === 'bn' ? toBnDigits(s) : s;
}
export function formatDate(date: string, lang: Lang) {
  const name = MONTHS[lang][Number(date.slice(5, 7)) - 1]!;
  const s = `${Number(date.slice(8, 10))} ${lang === 'en' ? name.slice(0, 3) : name} ${date.slice(0, 4)}`;
  return lang === 'bn' ? toBnDigits(s) : s;
}
export const DAYS = ['SAT', 'SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI'] as const;
export type Day = (typeof DAYS)[number];
export const DAY_LABEL: Record<Day, [string, string]> = {
  SAT: ['শনি', 'Sat'], SUN: ['রবি', 'Sun'], MON: ['সোম', 'Mon'], TUE: ['মঙ্গল', 'Tue'], WED: ['বুধ', 'Wed'], THU: ['বৃহঃ', 'Thu'], FRI: ['শুক্র', 'Fri'],
};
export const weekday = (date: string): Day => (['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const)[new Date(`${date}T00:00:00Z`).getUTCDay()]!;
