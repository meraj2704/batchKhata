'use client';
import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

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
export function Kpi({ label, value, note, change, icon: Icon, href, tint = 'bg-primary-soft text-primary', tone }: { label: string; value: ReactNode; note?: ReactNode; change?: number | null; icon?: LucideIcon; href?: string; tint?: string; tone?: string }) {
  const { n } = useI18n();
  const up = (change ?? 0) >= 0, Arrow = up ? ArrowUpRight : ArrowDownRight;
  const body = <>
    <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground"><span>{label}</span>{Icon && <span className={cn('grid size-9 shrink-0 place-items-center rounded-md', tint)}><Icon className="size-[1.125rem]" /></span>}</div>
    <p className={cn('tnum mt-1 text-2xl leading-tight font-bold', tone)}>{value}</p>
    <p className="tnum mt-1 text-sm text-muted-foreground">{change != null && <span className={cn('mr-1 inline-flex items-center align-bottom font-medium', up ? 'text-paid' : 'text-due')}><Arrow className="size-4" />{n(Math.abs(Math.round(change * 100)))}%</span>}{note}</p>
  </>;
  const cls = 'block min-w-0 surface p-4 lg:p-5';
  return href ? <Link href={href} className={cn(cls, 'transition-shadow hover:shadow-lift')}>{body}</Link> : <div className={cls}>{body}</div>;
}
