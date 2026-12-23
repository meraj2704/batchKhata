export const PLANS = {
  SMALL: { limit: 100, monthly: 49_900, yearly: 499_000, name: ['স্মল', 'Small'] },
  STANDARD: { limit: 300, monthly: 89_900, yearly: 899_000, name: ['স্ট্যান্ডার্ড', 'Standard'] },
  PLUS: { limit: 700, monthly: 159_900, yearly: 1_599_000, name: ['প্লাস', 'Plus'] },
} as const;
export type Plan = keyof typeof PLANS;
export const PLAN_KEYS = Object.keys(PLANS) as Plan[];
export const SMS_PRICE_PAISA = 30;
export const TRIAL_DAYS = 30;
export const GRACE_DAYS = 5;
export const RETENTION_DAYS = 90;
export const TRIAL_REMINDER_DAYS = [7, 3, 1];
export const planFor = (students: number): Plan => PLAN_KEYS.find((p) => students <= PLANS[p].limit) ?? 'PLUS';

export type AccessState = 'TRIAL' | 'ACTIVE' | 'GRACE' | 'READ_ONLY' | 'SUSPENDED';
const DAY = 86_400_000;
/** One place decides what a centre may do. Paid time wins over trial; grace applies to paid plans only. */
export function accessState(c: { trialEndsAt: Date | string; paidUntil: Date | string | null; suspendedAt: Date | string | null }, now: Date) {
  const t = now.getTime();
  const trial = new Date(c.trialEndsAt).getTime();
  const paid = c.paidUntil ? new Date(c.paidUntil).getTime() : 0;
  const left = (end: number) => Math.max(0, Math.ceil((end - t) / DAY));
  const readOnlySince = Math.max(trial, paid ? paid + GRACE_DAYS * DAY : 0);
  const base = { deleteAfter: new Date(readOnlySince + RETENTION_DAYS * DAY) };
  if (c.suspendedAt) return { ...base, state: 'SUSPENDED' as AccessState, daysLeft: 0 };
  if (paid > t) return { ...base, state: 'ACTIVE' as AccessState, daysLeft: left(paid) };
  if (trial > t) return { ...base, state: 'TRIAL' as AccessState, daysLeft: left(trial) };
  if (paid && paid + GRACE_DAYS * DAY > t) return { ...base, state: 'GRACE' as AccessState, daysLeft: left(paid + GRACE_DAYS * DAY) };
  return { ...base, state: 'READ_ONLY' as AccessState, daysLeft: 0 };
}
