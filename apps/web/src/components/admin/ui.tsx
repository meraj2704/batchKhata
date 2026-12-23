'use client';
import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { dhakaDate, type AccessState } from '@batchkhata/shared/client';
import { useI18n } from '@/lib/i18n';
import type { Access } from '@/lib/types';
import { cn } from '@/lib/utils';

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
export function Panel({ title, sub, action, children, className, flush }: { title: ReactNode; sub?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cn('min-w-0 surface', flush && 'overflow-hidden', className)}>
      <div className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 lg:px-5"><div><h2 className="font-semibold">{title}</h2>{sub && <p className="text-sm text-muted-foreground">{sub}</p>}</div>{action}</div>
      <div className={cn(flush ? 'border-t' : 'px-4 pb-5 lg:px-5')}>{children}</div>
    </section>
  );
}
export const PanelLink = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href} className="no-print shrink-0 py-2 text-sm font-medium text-primary hover:underline">{children}</Link>;

/** One headline number. `change` is a share, for example 0.12 for 12% more than before. */
export function Kpi({ label, value, note, change, icon: Icon, href }: { label: string; value: ReactNode; note?: ReactNode; change?: number | null; icon?: LucideIcon; href?: string }) {
  const up = (change ?? 0) >= 0, Arrow = up ? ArrowUpRight : ArrowDownRight;
  const body = <>
    <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground"><span>{label}</span>{Icon && <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary-soft text-primary"><Icon className="size-[1.125rem]" /></span>}</div>
    <p className="tnum mt-1 text-2xl leading-tight font-bold">{value}</p>
    <p className="tnum mt-1 text-sm text-muted-foreground">{change != null && <span className={cn('mr-1 inline-flex items-center font-medium', up ? 'text-paid' : 'text-due')}><Arrow className="size-4" />{Math.abs(Math.round(change * 100))}%</span>}{note}</p>
  </>;
  const cls = 'block min-w-0 surface p-4 lg:p-5';
  return href ? <Link href={href} className={cn(cls, 'transition-shadow hover:shadow-lift')}>{body}</Link> : <div className={cls}>{body}</div>;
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
