import { describe, expect, it } from 'vitest';
import * as s from '../src/index';

describe('money', () => {
  it('parses without floating point', () => {
    expect(s.parseTaka('1,500.50')).toBe(150050);
    expect(s.parseTaka('১৫০০')).toBe(150000);
    expect(s.parseTaka('0.29')).toBe(29);
    expect(s.parseTaka('19.9')).toBe(1990);
    for (const bad of ['', '-5', '1.234', 'abc', '1e5']) expect(s.parseTaka(bad)).toBeNull();
  });
  it('formats with local grouping', () => {
    expect(s.formatTaka(123456700)).toBe('৳12,34,567');
    expect(s.formatTaka(50)).toBe('৳0.50');
    expect(s.formatTaka(-150000, 'bn')).toBe('-৳১,৫০০');
  });
});
describe('dates in Dhaka', () => {
  it('uses the local day, not the UTC day', () => {
    expect(s.dhakaDate(new Date('2026-12-31T18:00:00Z'))).toBe('2027-01-01');
    expect(s.dhakaMonth(new Date('2026-12-31T17:59:59Z'))).toBe('2026-12');
  });
  it('month arithmetic', () => {
    expect(s.addMonths('2026-12', 1)).toBe('2027-01');
    expect(s.addMonths('2026-01', -1)).toBe('2025-12');
    expect(s.monthEnd('2028-02')).toBe('2028-02-29');
    expect(s.isDate('2026-02-30')).toBe(false);
    expect(s.weekday('2026-12-23')).toBe('WED');
  });
  it('quiet hours: 9 am allowed, 9 pm not', () => {
    const at = (h: string) => new Date(`2026-12-23T${h}:00+06:00`);
    expect(s.isQuiet(at('08:59'))).toBe(true);
    expect(s.isQuiet(at('09:00'))).toBe(false);
    expect(s.isQuiet(at('20:59'))).toBe(false);
    expect(s.isQuiet(at('21:00'))).toBe(true);
    expect(s.nextAllowed(at('22:00')).toISOString()).toBe(new Date('2026-12-24T09:00:00+06:00').toISOString());
    expect(s.nextAllowed(at('00:30')).toISOString()).toBe(at('09:00').toISOString());
  });
});
describe('phone', () => {
  it('accepts common forms', () => {
    for (const p of ['01712345678', '+880 1712-345678', '8801712345678', 1712345678, '০১৭১২৩৪৫৬৭৮']) expect(s.normalizePhone(p)).toBe('8801712345678');
    for (const p of ['01212345678', '0171234567', '', 'abc', '017123456789']) expect(s.normalizePhone(p)).toBeNull();
  });
});
describe('sms', () => {
  it('counts parts', () => {
    expect(s.smsParts('ক'.repeat(70)).parts).toBe(1);
    expect(s.smsParts('ক'.repeat(71)).parts).toBe(2);
    expect(s.smsParts('ক'.repeat(134)).parts).toBe(2);
    expect(s.smsParts('ক'.repeat(135)).parts).toBe(3);
    expect(s.smsParts('a'.repeat(160)).parts).toBe(1);
    expect(s.smsParts('a'.repeat(161)).parts).toBe(2);
    expect(s.smsParts('€'.repeat(80)).parts).toBe(1);
    expect(s.smsParts('').parts).toBe(0);
  });
  it('default messages fit one part even with long names', () => {
    const vars = {
      bn: { student: 'মোহাম্মদ আব্দুল্লাহ আল মামুন চৌধুরী', centre: 'আলোকিত একাডেমিক কোচিং', date: '২৩ সেপ্টেম্বর', batch: 'এসএসসি গণিত ব্যাচ', amount: '৯৯,৯৯৯.৫০', receipt: '৯৯৯৯৯', due: '৯৯,৯৯৯.৫০', exam: 'অর্ধবার্ষিক মডেল টেস্ট', marks: '৯৯.৫', full: '১০০', rank: '১০০' },
      en: { student: 'Mohammad Abdullah Al Mamun Chowdhury', centre: 'Alokito Academic Coach', date: '23 Sep', batch: 'SSC', amount: '99,999.50', receipt: '99999', due: '99,999.50', exam: 'Half yearly model test', marks: '99.5', full: '100', rank: '100' },
    };
    for (const lang of ['bn', 'en'] as const) for (const t of s.TEMPLATE_TYPES) {
      const out = s.renderSms(s.DEFAULT_TEMPLATES[lang][t], vars[lang]);
      expect(s.smsParts(out).parts, out).toBe(1);
      expect(out).not.toContain('{');
      if (t === 'RECEIPT') expect(out).toContain(vars[lang].amount);
    }
  });
});
describe('rank', () => {
  it('shares ranks and skips', () => {
    expect(s.rankMarks([{ marks: 80 }, { marks: 90 }, { marks: 80 }, { marks: null }, { marks: 70 }]).map((r) => r.rank)).toEqual([2, 1, 2, null, 4]);
    expect(s.averageMarks([{ marks: 10 }, { marks: 5 }, { marks: null }])).toBe(7.5);
    expect(s.averageMarks([{ marks: null }])).toBeNull();
  });
});
describe('access', () => {
  const now = new Date('2026-12-23T00:00:00Z');
  const d = (n: number) => new Date(now.getTime() + n * 86400000);
  it('trial, paid, grace, read only', () => {
    expect(s.accessState({ trialEndsAt: d(7), paidUntil: null, suspendedAt: null }, now)).toMatchObject({ state: 'TRIAL', daysLeft: 7 });
    expect(s.accessState({ trialEndsAt: d(-1), paidUntil: null, suspendedAt: null }, now).state).toBe('READ_ONLY');
    expect(s.accessState({ trialEndsAt: d(-40), paidUntil: d(-4), suspendedAt: null }, now)).toMatchObject({ state: 'GRACE', daysLeft: 1 });
    expect(s.accessState({ trialEndsAt: d(-40), paidUntil: d(-5), suspendedAt: null }, now).state).toBe('READ_ONLY');
    expect(s.accessState({ trialEndsAt: d(7), paidUntil: d(9), suspendedAt: now }, now).state).toBe('SUSPENDED');
  });
  it('picks plan by size', () => { expect([s.planFor(100), s.planFor(101), s.planFor(300), s.planFor(701)]).toEqual(['SMALL', 'STANDARD', 'STANDARD', 'PLUS']); });
});
describe('schemas', () => {
  it('needs a reason for a discount', () => {
    expect(s.discountSchema.safeParse({ discountPaisa: 100 }).success).toBe(false);
    expect(s.discountSchema.safeParse({ discountPaisa: 100, discountReason: 'sibling' }).success).toBe(true);
  });
  it('rejects fractional paisa', () => { expect(s.zPaisa.safeParse(10.5).success).toBe(false); });
});
