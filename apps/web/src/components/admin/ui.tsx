'use client';
import type { ReactNode } from 'react';
import { dhakaDate, type AccessState } from '@batchkhata/shared/client';
import { useI18n } from '@/lib/i18n';
import type { Access } from '@/lib/types';
import { cn } from '@/lib/utils';

export { Kpi, Panel, PanelLink } from '../panel/panel';

export function AdminPage({ title, sub, action, children }: { title: ReactNode; sub?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 p-4 pb-12 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h1 className="text-2xl leading-tight font-bold break-words">{title}</h1>{sub && <div className="text-sm text-muted-foreground">{sub}</div>}</div>
        {action && <div className="no-print flex flex-wrap items-center gap-2">{action}</div>}
      </div>
      {children}
    </div>
  );
}
export const STATE: Record<AccessState, string> = { ACTIVE: 'Active', TRIAL: 'Trial', GRACE: 'Grace', READ_ONLY: 'Expired', SUSPENDED: 'Suspended' };
const TONE: Record<AccessState, string> = { ACTIVE: 'bg-paid-soft text-paid', TRIAL: 'bg-primary-soft text-primary', GRACE: 'bg-warn-bg text-warn', READ_ONLY: 'bg-due-soft text-due', SUSPENDED: 'bg-due text-white' };
export const StateBadge = ({ access }: { access: Access }) => <span className={cn('tnum inline-block rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap', TONE[access.state])}>{STATE[access.state]}{access.daysLeft > 0 && `, ${access.daysLeft}d left`}</span>;

export function useDay() {
  const { date } = useI18n();
  return (iso: string | null | undefined) => (iso ? date(dhakaDate(new Date(iso))) : '-');
}
export interface Event { id: string; at: string; action: string; actor: string; centreId: string; centre: string; amountPaisa: number | null; note: string | null }
export const ACTION: Record<string, string> = { 'centre.create': 'Centre created', 'centre.export': 'Data downloaded', 'centre.suspend': 'Suspended', 'centre.unsuspend': 'Opened again', 'member.join': 'Staff joined', 'sms.topup': 'SMS balance changed', 'subscription.create': 'Plan payment' };
