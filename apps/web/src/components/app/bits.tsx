'use client';
import { ArrowLeft, CloudOff, Loader2, MoreVertical } from 'lucide-react';
import Link from 'next/link';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { addMonths, dhakaMonth, METHODS, parseTaka, type Method } from '@batchkhata/shared/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, errorText } from '@/lib/api';
import { useI18n, type I18n } from '@/lib/i18n';
import type { Due, SmsStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

export function Page({ title, sub, back, action, children, className, wide }: { title?: ReactNode; sub?: ReactNode; back?: string; action?: ReactNode; children: ReactNode; className?: string; wide?: boolean }) {
  const { t } = useI18n();
  return (
    <div className={cn('mx-auto w-full max-w-7xl p-4 pb-28 md:pb-10 lg:px-6 lg:pt-6', className)}><div className={cn('space-y-4 lg:space-y-5', !wide && 'max-w-3xl')}>
      {title && <header className="flex min-h-11 items-center gap-2">
        {back && <Button asChild variant="ghost" size="icon" className={cn('no-print -ml-2', back === '/app/more' && 'md:hidden')}><Link href={back} aria-label={t('পেছনে', 'Back')}><ArrowLeft /></Link></Button>}
        <div className="min-w-0 flex-1"><h1 className="text-2xl leading-tight font-bold break-words">{title}</h1>{sub && <p className="text-sm text-muted-foreground">{sub}</p>}</div>
        {action && <div className="no-print flex shrink-0 gap-2">{action}</div>}
      </header>}
      {children}
    </div></div>
  );
}
export const Section = ({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cn('space-y-2', className)}>
    {title && <div className="flex min-h-9 items-center justify-between gap-2"><h2 className="text-lg font-semibold">{title}</h2>{action}</div>}
    {children}
  </section>
);
export const Card = ({ className, ...p }: ComponentProps<'div'>) => <div className={cn('surface p-4', className)} {...p} />;

/** Loading, error and empty states for every list, in one place. */
export function Load<T>({ q, children, empty, rows = 4 }: { q: { data?: T; error: unknown; isPending: boolean; refetch: () => unknown }; children: (d: T) => ReactNode; empty?: ReactNode; rows?: number }) {
  const { t, lang } = useI18n();
  if (q.data !== undefined) return <>{Array.isArray(q.data) && !q.data.length && empty ? empty : children(q.data)}</>;
  if (q.error) return (
    <Card className="flex flex-col items-start gap-3">
      <p className="flex items-center gap-2">{q.error instanceof ApiError && q.error.code === 'OFFLINE' && <CloudOff className="size-5 shrink-0" />}{errorText(q.error, lang)}</p>
      <Button variant="outline" onClick={() => q.refetch()}>{t('আবার চেষ্টা করুন', 'Try again')}</Button>
    </Card>
  );
  return <div className="space-y-2" role="status" aria-label={t('লোড হচ্ছে', 'Loading')}>{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>;
}
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="rounded-xl border border-dashed border-input bg-card/60 p-8 text-center"><p className="text-muted-foreground">{children}</p>{action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}</div>;

export const Busy = ({ busy, children, ...p }: ComponentProps<typeof Button> & { busy?: boolean }) => <Button {...p} disabled={busy || p.disabled}>{busy && <Loader2 className="animate-spin" />}{children}</Button>;

export function Field({ label, hint, error, children, className }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; className?: string }) {
  return <Label className={cn('flex-col items-stretch gap-1.5 leading-normal', className)}><span className="font-medium">{label}</span>{children}{hint && !error && <span className="text-sm font-normal text-muted-foreground">{hint}</span>}{error && <span role="alert" className="text-sm font-normal text-destructive">{error}</span>}</Label>;
}
export const Select = ({ className, ...p }: ComponentProps<'select'>) => <select className={cn('select h-11 w-full min-w-0 rounded-md border border-input bg-card pr-9 pl-3 shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50', className)} {...p} />;

/** Money typed by a person. Keeps the text, reports paisa (null while it is not a valid amount). */
export function MoneyInput({ value, onChange, ...p }: Omit<ComponentProps<typeof Input>, 'value' | 'onChange'> & { value: string; onChange: (text: string, paisa: number | null) => void }) {
  return <div className="relative"><span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">৳</span><Input inputMode="decimal" autoComplete="off" className="tnum pl-8" value={value} onChange={(e) => onChange(e.target.value, parseTaka(e.target.value))} {...p} /></div>;
}
export const takaText = (paisa: number) => (paisa % 100 ? (paisa / 100).toFixed(2) : String(paisa / 100));

export function MonthSelect({ value, onChange, all }: { value: string; onChange: (m: string) => void; all?: boolean }) {
  const { t, month } = useI18n();
  const now = dhakaMonth(new Date());
  return <Select aria-label={t('মাস', 'Month')} value={value} onChange={(e) => onChange(e.target.value)}>{all && <option value="">{t('সব মাস', 'All months')}</option>}{Array.from({ length: 13 }, (_, i) => addMonths(now, -i)).map((m) => <option key={m} value={m}>{month(m)}</option>)}</Select>;
}
export const methodName = ({ t }: I18n, m: Method) => ({ CASH: t('নগদ', 'Cash'), BKASH: t('বিকাশ', 'bKash'), NAGAD: t('নগদ (Nagad)', 'Nagad'), BANK: t('ব্যাংক', 'Bank') })[m];
export function MethodPick({ value, onChange }: { value: Method; onChange: (m: Method) => void }) {
  const i = useI18n();
  return <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={i.t('মাধ্যম', 'Method')}>{METHODS.map((m) => <button type="button" key={m} role="radio" aria-checked={value === m} onClick={() => onChange(m)} className={cn('min-h-11 rounded-md border border-input bg-card px-1 text-sm font-medium', value === m && 'border-primary bg-primary text-primary-foreground')}>{methodName(i, m)}</button>)}</div>;
}

export function DueStatus({ status }: { status: Due['status'] }) {
  const { t } = useI18n();
  const [text, cls] = { UNPAID: [t('বাকি', 'Unpaid'), 'bg-due-soft text-due'], PARTIAL: [t('আংশিক', 'Part paid'), 'bg-warn-bg text-warn'], PAID: [t('পরিশোধ', 'Paid'), 'bg-paid-soft text-paid'], WRITTEN_OFF: [t('মওকুফ', 'Written off'), 'bg-muted text-muted-foreground'] }[status] as [string, string];
  return <span className={cn('inline-block rounded-full px-2 text-sm font-medium', cls)}>{text}</span>;
}
export function SmsState({ status, testMode }: { status: SmsStatus; testMode: boolean }) {
  const { t } = useI18n();
  const map: Record<SmsStatus, [string, string]> = {
    QUEUED: [t('অপেক্ষায়', 'Waiting'), 'text-warn'], SENDING: [t('পাঠানো হচ্ছে', 'Sending'), 'text-warn'], SENT: [t('পাঠানো হয়েছে', 'Sent'), 'text-foreground'], DELIVERED: [t('পৌঁছেছে', 'Delivered'), 'text-paid'],
    FAILED: [t('ব্যর্থ, টাকা ফেরত', 'Failed, refunded'), 'text-due'], NO_BALANCE: [t('ব্যালেন্স নেই', 'No balance'), 'text-due'], CANCELLED: [t('বাতিল', 'Cancelled'), 'text-muted-foreground'],
  };
  // In test mode nobody was told anything, so never say "sent" or "delivered".
  const [text, cls] = testMode && (status === 'SENT' || status === 'DELIVERED') ? [t('টেস্ট মোড: পাঠানো হয়নি', 'Test mode: not sent'), 'text-warn'] : map[status];
  return <span className={cn('text-sm font-medium', cls)}>{text}</span>;
}
const TINT = ['bg-[#e6ecff] text-[#2b479f]', 'bg-[#e2f5ec] text-[#0f6242]', 'bg-[#fdeedd] text-[#874a0c]', 'bg-[#f1e9fd] text-[#5f3a9e]', 'bg-[#e0f3f7] text-[#0d5c70]', 'bg-[#fde8ef] text-[#94305a]'];
/** A person's first letter. The colour only helps the eye find the same row again. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold', TINT[h % TINT.length], className)}>{[...name.trim()][0]?.toUpperCase()}</span>;
}
export const studentName = (s: { name: string | null; no: number }, { t, n }: I18n) => s.name ?? t(`শিক্ষার্থী #${n(s.no)}`, `Student #${s.no}`);

/** Asks before something that matters. `reason` adds a required text box. */
export function Confirm({ open, onClose, title, children, action, danger, reason, busy, onConfirm }: { open: boolean; onClose: () => void; title: string; children?: ReactNode; action: string; danger?: boolean; reason?: boolean; busy?: boolean; onConfirm: (reason: string) => void }) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); setText(''); } }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription asChild><div className="space-y-2">{children}</div></DialogDescription></DialogHeader>
        {reason && <Field label={t('কারণ', 'Reason')}><Input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} /></Field>}
        <DialogFooter><Button variant="outline" onClick={onClose}>{t('না', 'Cancel')}</Button><Busy busy={busy} variant={danger ? 'destructive' : 'default'} disabled={reason && !text.trim()} onClick={() => onConfirm(text.trim())}>{action}</Busy></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
export function Menu({ items }: { items: ({ label: string; onSelect: () => void; danger?: boolean } | false | null | undefined)[] }) {
  const { t } = useI18n();
  const list = items.filter((i) => !!i);
  if (!list.length) return null;
  return <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={t('আরও', 'More actions')}><MoreVertical /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{list.map((i) => <DropdownMenuItem key={i.label} variant={i.danger ? 'destructive' : 'default'} className="min-h-10" onSelect={i.onSelect}>{i.label}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>;
}
