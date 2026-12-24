'use client';
import { ChevronLeft, ChevronRight, Receipt, RotateCcw, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { addDays, dhakaDate, METHODS } from '@batchkhata/shared/client';
import { Avatar, Empty, Load, methodName, Page, studentName } from '@/components/app/bits';
import { useCentre } from '@/components/app/shell';
import { BarList } from '@/components/panel/charts';
import { Kpi, Panel } from '@/components/panel/panel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Cash } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function CashPage() {
  const i = useI18n();
  const { t, n, taka } = i;
  const { owner } = useCentre();
  const now = dhakaDate(new Date());
  const [date, setDate] = useState(now);
  const q = useApi<Cash>(`/fees/cash?date=${date}`);
  return (
    <Page wide title={t('দৈনিক জমা', 'Daily cash')} sub={owner ? t('কে কত টাকা নিয়েছেন, দিন ধরে', 'Who took how much, day by day') : t('আপনি যা জমা নিয়েছেন', 'What you collected')}>
      <div className="flex gap-2 md:max-w-sm">
        <Button variant="outline" size="icon" aria-label={t('আগের দিন', 'Day before')} onClick={() => setDate(addDays(date, -1))}><ChevronLeft /></Button>
        <Input type="date" className="flex-1" aria-label={t('তারিখ', 'Date')} max={now} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <Button variant="outline" size="icon" aria-label={t('পরের দিন', 'Next day')} disabled={date >= now} onClick={() => setDate(addDays(date, 1))}><ChevronRight /></Button>
      </div>
      <Load q={q}>{(d) => {
        const back = d.people.reduce((a, p) => a + p.reversedPaisa, 0), count = d.payments.filter((p) => p.kind === 'PAYMENT').length;
        const byMethod = METHODS.map((m) => ({ label: methodName(i, m), value: d.people.reduce((a, p) => a + (p.byMethod[m] ?? 0), 0) })).filter((x) => x.value !== 0);
        return (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 [&>*:first-child]:max-md:col-span-2">
              <Kpi icon={Wallet} tint="bg-paid-soft text-paid" tone="text-paid" label={t('মোট জমা', 'Total collected')} value={taka(d.totalPaisa)} note={i.date(d.date)} />
              <Kpi icon={Receipt} label={t('রসিদ', 'Receipts')} value={n(count)} note={count ? t(`গড়ে ${taka(Math.round(d.payments.reduce((a, p) => a + Math.max(0, p.amountPaisa), 0) / count / 100) * 100)}`, `${taka(Math.round(d.payments.reduce((a, p) => a + Math.max(0, p.amountPaisa), 0) / count / 100) * 100)} on average`) : ''} />
              <Kpi icon={RotateCcw} tint="bg-due-soft text-due" label={t('বাতিল', 'Reversed')} value={taka(back)} note={t('মোট থেকে বাদ দেওয়া', 'Already taken off')} />
            </div>
            {!d.payments.length ? <Empty>{t('এই দিনে কোনো জমা নেই।', 'No payments on this day.')}</Empty> : (
              <div className="grid items-start gap-4 lg:grid-cols-[1fr_22rem] lg:gap-5">
                <div className="space-y-4 lg:order-2">
                  <Panel flush title={t('কে কত নিয়েছেন', 'Who collected')}><ul className="divide-y">{d.people.map((p) => <li key={p.memberId} className="flex items-start gap-3 px-4 py-3 lg:px-5"><Avatar name={p.name} /><div className="min-w-0 flex-1"><div className="flex justify-between gap-2 font-semibold"><span className="truncate">{p.name}</span><span className="tnum">{taka(p.totalPaisa)}</span></div><dl className="tnum text-sm text-muted-foreground">{METHODS.filter((m) => p.byMethod[m] !== undefined).map((m) => <div key={m} className="flex justify-between"><dt>{methodName(i, m)}</dt><dd>{taka(p.byMethod[m]!)}</dd></div>)}{p.reversedPaisa > 0 && <div className="flex justify-between text-due"><dt>{t('বাতিল (বাদ দেওয়া)', 'Reversed (already taken off)')}</dt><dd>{taka(p.reversedPaisa)}</dd></div>}</dl></div></li>)}</ul></Panel>
                  {byMethod.length > 1 && <Panel title={t('মাধ্যম ধরে', 'By method')}><BarList format={taka} rows={byMethod} /></Panel>}
                </div>
                <Panel flush title={t('রসিদ', 'Receipts')}><ul className="divide-y">{d.payments.map((p) => <li key={p.id}><Link href={`/app/receipt?id=${p.id}`} className="flex min-h-15 items-center gap-3 px-4 py-2 hover:bg-muted/60 lg:px-5"><Avatar name={studentName(p.student, i)} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{studentName(p.student, i)}</span><span className="block truncate text-sm text-muted-foreground">{t(`রসিদ ${n(p.receiptNo)}`, `Receipt ${p.receiptNo}`)} · {methodName(i, p.method)} · {p.collectedBy}</span></span><span className={cn('tnum font-bold', p.amountPaisa < 0 && 'text-due')}>{taka(p.amountPaisa)}</span></Link></li>)}</ul></Panel>
              </div>
            )}
          </>
        );
      }}</Load>
    </Page>
  );
}
