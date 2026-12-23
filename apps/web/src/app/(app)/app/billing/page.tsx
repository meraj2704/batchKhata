'use client';
import { PLAN_KEYS, PLANS } from '@batchkhata/shared/client';
import { Card, Load, methodName, Page, Section } from '@/components/app/bits';
import { PayInfo } from '@/components/app/pay-info';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Billing } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function BillingPage() {
  const i = useI18n();
  const { t, n, taka, date, lang } = i;
  const q = useApi<Billing>('/centre/billing');
  const day = (iso: string) => date(new Date(Date.parse(iso) + 6 * 3600_000).toISOString().slice(0, 10));
  return (
    <Page wide title={t('প্ল্যান ও পেমেন্ট', 'Plan and payment')} back="/app/more">
      <Load q={q}>{(b) => (
        <>
          <Card><p className="text-lg font-semibold">{{ TRIAL: t('ফ্রি ট্রায়াল চলছে', 'Free trial'), ACTIVE: t('প্ল্যান চালু আছে', 'Plan is active'), GRACE: t('মেয়াদ শেষ, অল্প কয়েক দিন সময় আছে', 'Plan ended, a few days of grace left'), READ_ONLY: t('মেয়াদ শেষ', 'Plan ended'), SUSPENDED: '' }[b.access.state]}</p>
            <p>{b.access.state === 'READ_ONLY' ? t(`${day(b.access.deleteAfter)} পর্যন্ত আপনার তথ্য রাখা হবে।`, `Your data is kept until ${day(b.access.deleteAfter)}.`) : t(`${n(b.access.daysLeft)} দিন বাকি, ${day(b.access.state === 'TRIAL' ? b.trialEndsAt : b.paidUntil!)} পর্যন্ত`, `${b.access.daysLeft} days left, until ${day(b.access.state === 'TRIAL' ? b.trialEndsAt : b.paidUntil!)}`)}</p>
            <p className="mt-2 text-muted-foreground">{t(`চলমান শিক্ষার্থী ${n(b.activeStudents)} জন`, `${b.activeStudents} active students`)}</p></Card>
          <ul className="grid gap-2 sm:grid-cols-3">{PLAN_KEYS.map((k) => { const p = PLANS[k]; const mine = b.plan === k; return <li key={k} className={cn('surface p-4', mine && 'border-2 border-primary')}><p className="font-semibold">{p.name[lang === 'bn' ? 0 : 1]}{mine && <span className="ml-2 text-sm font-normal text-primary">{t('আপনার প্ল্যান', 'Your plan')}</span>}</p><p className="text-sm text-muted-foreground">{t(`${n(p.limit)} জন পর্যন্ত`, `Up to ${p.limit} students`)}</p><p className="tnum mt-1 text-xl font-bold">{taka(p.monthly)}<span className="text-sm font-normal text-muted-foreground">/{t('মাস', 'month')}</span></p><p className="tnum text-sm text-muted-foreground">{taka(p.yearly)}/{t('বছর', 'year')}</p></li>; })}</ul>
          <PayInfo what={t('প্ল্যানের পেমেন্ট', 'Plan payment')} />
          {b.payments.length > 0 && <Section title={t('আগের পেমেন্ট', 'Past payments')}><ul className="khata">{b.payments.map((p) => <li key={p.id} className="tnum flex min-h-14 items-center justify-between gap-3 px-4"><span>{day(p.startsAt)} – {day(p.endsAt)}<span className="block text-sm text-muted-foreground">{PLANS[p.plan].name[lang === 'bn' ? 0 : 1]}, {methodName(i, p.method)}{p.trxId && ` ${p.trxId}`}</span></span><b>{taka(p.amountPaisa)}</b></li>)}</ul></Section>}
        </>
      )}</Load>
    </Page>
  );
}
