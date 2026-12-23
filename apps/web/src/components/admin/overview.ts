import type { AccessState } from '@batchkhata/shared/client';
import { useI18n } from '@/lib/i18n';
import type { Event } from './ui';

export interface Attention { id: string; name: string; owner: string | null; phone: string | null; kind: 'GRACE' | 'EXPIRED' | 'TRIAL_ENDING' | 'PLAN_ENDING' | 'LOW_SMS'; daysLeft: number; smsBalancePaisa: number }
export interface Overview {
  month: string; states: Record<AccessState, number>; centres: number; newCentres: number; activeStudents: number; incomePaisa: number; incomeBeforePaisa: number; mrrPaisa: number; waiting: number;
  smsParts: number; smsFailed: number; smsBalancePaisa: number; smsTestMode: boolean; attentionCount: number; attention: Attention[]; activity: Event[]; trend: { month: string; planPaisa: number; smsPaisa: number }[];
}
export function useAttention() {
  const { taka } = useI18n();
  return (a: Attention) => ({ GRACE: `Plan ended. Stops in ${a.daysLeft} days`, EXPIRED: 'Expired. Read only now', TRIAL_ENDING: `Trial ends in ${a.daysLeft} days`, PLAN_ENDING: `Plan ends in ${a.daysLeft} days`, LOW_SMS: `SMS balance low: ${taka(a.smsBalancePaisa)}` })[a.kind].replace(/\b1 days/, '1 day');
}
