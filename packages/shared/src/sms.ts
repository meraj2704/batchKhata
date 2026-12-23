import { formatAmount, type Lang } from './money';
import { formatDate } from './dates';

const GSM = new Set('@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà');
const GSM_EXT = new Set('^{}\\[~]|€\f');

/** Counts what operators bill. Any character outside GSM-7 (all Bangla, and the ৳ sign) makes the message Unicode. */
export function smsParts(text: string): { unicode: boolean; length: number; parts: number; perPart: number } {
  let gsm = 0;
  let unicode = false;
  for (const ch of text) {
    if (GSM.has(ch)) gsm += 1;
    else if (GSM_EXT.has(ch)) gsm += 2;
    else { unicode = true; break; }
  }
  const length = unicode ? text.length : gsm; // UTF-16 units for UCS-2
  const [one, many] = unicode ? [70, 67] : [160, 153];
  const parts = length === 0 ? 0 : length <= one ? 1 : Math.ceil(length / many);
  return { unicode, length, parts, perPart: parts > 1 ? many : one };
}

export const SMS_TYPES = ['ABSENCE', 'RECEIPT', 'REMINDER', 'RESULT', 'NOTICE'] as const;
export type SmsType = (typeof SMS_TYPES)[number];
export const TEMPLATE_TYPES = ['ABSENCE', 'RECEIPT', 'REMINDER', 'RESULT'] as const;
export type TemplateType = (typeof TEMPLATE_TYPES)[number];

export const TEMPLATE_VARS: Record<TemplateType, string[]> = {
  ABSENCE: ['student', 'date', 'batch', 'centre'],
  RECEIPT: ['student', 'amount', 'receipt', 'due', 'centre'],
  REMINDER: ['student', 'due', 'centre'],
  RESULT: ['student', 'exam', 'marks', 'full', 'rank', 'centre'],
};
export const DEFAULT_TEMPLATES: Record<Lang, Record<TemplateType, string>> = {
  bn: {
    ABSENCE: '{student} {date} ক্লাসে অনুপস্থিত ছিল। -{centre}',
    RECEIPT: '{student}: জমা ৳{amount}, রসিদ {receipt}, বাকি ৳{due}। -{centre}',
    REMINDER: '{student}-এর বেতন বাকি ৳{due}। দয়া করে দিন। -{centre}',
    RESULT: '{student}: {exam} {marks}/{full}, মেধাক্রম {rank}। -{centre}',
  },
  en: {
    ABSENCE: '{student} was absent from class on {date}. -{centre}',
    RECEIPT: '{student}: received Tk {amount}, receipt {receipt}, due Tk {due}. -{centre}',
    REMINDER: '{student}: fee due is Tk {due}. Please pay. -{centre}',
    RESULT: '{student}: {exam} {marks}/{full}, rank {rank}. -{centre}',
  },
};
export const unknownVars = (type: TemplateType, text: string) =>
  [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).filter((v) => !TEMPLATE_VARS[type].includes(v));

const fill = (tpl: string, vars: Record<string, string>) => tpl.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
/** Cut without leaving a dangling Bangla vowel sign or hasanta at the end. */
function cut(s: string, max: number): string {
  if (s.length <= max) return s;
  let out = s.slice(0, Math.max(1, max));
  if (/[\uD800-\uDBFF]$/.test(out)) out = out.slice(0, -1);
  return out.replace(/[\s্]+$/u, '');
}

/** Fills a template. If it runs past one part, names are shortened (exam, student, then centre) until it fits. */
export function renderSms(tpl: string, vars: Record<string, string>, fit = true): string {
  const text = fill(tpl, vars);
  if (!fit || smsParts(text).parts <= 1) return text;
  const v = { ...vars };
  for (const [key, min] of [['exam', 8], ['student', 8], ['batch', 6], ['centre', 6], ['exam', 3], ['student', 4], ['centre', 3]] as const) {
    if (!v[key]) continue;
    const { length, unicode } = smsParts(fill(tpl, v));
    const over = length - (unicode ? 70 : 160);
    if (over <= 0) break;
    v[key] = cut(v[key], Math.max(min, v[key].length - over));
  }
  return fill(tpl, v);
}
export const smsMoney = (paisa: number, lang: Lang) => formatAmount(paisa, lang);
/** Short date for messages: no year. */
export const smsDate = (date: string, lang: Lang) => formatDate(date, lang).replace(/ [\d০-৯]{4}$/, '');
