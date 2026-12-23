/** Money is always a whole number of paisa. 1 taka = 100 paisa. */
const BN = '০১২৩৪৫৬৭৮৯';
export type Lang = 'bn' | 'en';

export const toBnDigits = (s: string | number) => String(s).replace(/\d/g, (d) => BN[Number(d)]!);
export const toEnDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN.indexOf(d)));

/** "1,500.50" or "১৫০০" -> paisa. Returns null when not a valid amount. No floating point. */
export function parseTaka(input: string | number): number | null {
  const s = toEnDigits(String(input)).replace(/[,\s৳]/g, '');
  const m = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

/** Plain text amount without the taka sign, Indian/Bangladeshi grouping: 12,34,567.50 */
export function formatAmount(paisa: number, lang: Lang = 'en'): string {
  const abs = Math.abs(paisa);
  const whole = String(Math.trunc(abs / 100));
  const frac = abs % 100;
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const s = `${paisa < 0 ? '-' : ''}${rest ? `${rest},` : ''}${last3}${frac ? `.${String(frac).padStart(2, '0')}` : ''}`;
  return lang === 'bn' ? toBnDigits(s) : s;
}
export const formatTaka = (paisa: number, lang: Lang = 'en') =>
  paisa < 0 ? `-৳${formatAmount(-paisa, lang)}` : `৳${formatAmount(paisa, lang)}`;
