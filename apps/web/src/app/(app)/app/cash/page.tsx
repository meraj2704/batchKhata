'use client';
import Link from 'next/link';
import { useState } from 'react';
import { dhakaDate, METHODS } from '@batchkhata/shared/client';
import { Card, Empty, Load, methodName, Page, Section, studentName } from '@/components/app/bits';
import { Input } from '@/components/ui/input';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Cash } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function CashPage() {
  const i = useI18n();
  const { t, n, taka } = i;
  const now = dhakaDate(new Date());
  const [date, setDate] = useState(now);
  const q = useApi<Cash>(`/fees/cash?date=${date}`);
  return (
    <Page wide title={t('দৈনিক জমা', 'Daily cash')}>
      <Input type="date" className="md:max-w-xs" aria-label={t('তারিখ', 'Date')} max={now} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      <Load q={q}>{(d) => (
        <>
          <div><p className="text-muted-foreground">{t('মোট জমা', 'Total collected')}</p><p className="tnum text-4xl font-bold text-paid">{taka(d.totalPaisa)}</p></div>
          {!d.payments.length ? <Empty>{t('এই দিনে কোনো জমা নেই।', 'No payments on this day.')}</Empty> : (
            <>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{d.people.map((p) => <Card key={p.memberId}><div className="flex justify-between gap-2 font-semibold"><span>{p.name}</span><span className="tnum">{taka(p.totalPaisa)}</span></div><dl className="tnum mt-2 text-sm">{METHODS.filter((m) => p.byMethod[m] !== undefined).map((m) => <div key={m} className="flex justify-between"><dt>{methodName(i, m)}</dt><dd>{taka(p.byMethod[m]!)}</dd></div>)}{p.reversedPaisa > 0 && <div className="flex justify-between text-due"><dt>{t('বাতিল (বাদ দেওয়া)', 'Reversed (already taken off)')}</dt><dd>{taka(p.reversedPaisa)}</dd></div>}</dl></Card>)}</div>
              <Section title={t('রসিদ', 'Receipts')}><ul className="khata">{d.payments.map((p) => <li key={p.id}><Link href={`/app/receipt?id=${p.id}`} className="flex min-h-14 items-center gap-3 pr-3 hover:bg-muted/60"><span className="tnum w-11 shrink-0 text-center text-sm text-muted-foreground">{n(p.receiptNo)}</span><span className="min-w-0 flex-1"><span className="block truncate font-medium">{studentName(p.student, i)}</span><span className="block text-sm text-muted-foreground">{methodName(i, p.method)}, {p.collectedBy}</span></span><span className={cn('tnum font-bold', p.amountPaisa < 0 && 'text-due')}>{taka(p.amountPaisa)}</span></Link></li>)}</ul></Section>
            </>
          )}
        </>
      )}</Load>
    </Page>
  );
}
