import { toEnDigits } from './money';
/** Any common way to write a Bangladeshi mobile number -> "8801XXXXXXXXX", or null. */
export function normalizePhone(input: string | number): string | null {
  const d = toEnDigits(String(input)).replace(/[\s\-().+]/g, '');
  const m = /^(?:00)?(?:88)?0?(1[3-9]\d{8})$/.exec(d);
  return m ? `880${m[1]}` : null;
}
/** "8801712345678" -> "01712345678" */
export const localPhone = (p: string) => p.replace(/^88/, '');
