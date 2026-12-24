'use client';
import { CalendarCheck, Download, HandCoins, Layers, Printer, Users, Wallet, type LucideIcon } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { dhakaDate } from '@batchkhata/shared/client';
import { Busy, Card, Load, Page } from '@/components/app/bits';
import { monthRange, RangePick, rangeOk, rangeQuery } from '@/components/panel/range';
import { DataTable } from '@/components/panel/table';
import { Button } from '@/components/ui/button';
import { download } from '@/lib/api';
import { useAction, useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { ReportTable } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Line { id: string; cells: (string | number | null)[] }
/** `dated` reports cover a period; the others show how things are now. */
const KINDS: { kind: string; dated?: boolean; icon: LucideIcon; title: [string, string]; text: [string, string] }[] = [
  { kind: 'collection', dated: true, icon: Wallet, title: ['ফি আদায়', 'Fees collected'], text: ['প্রতিটি রসিদ', 'Every receipt'] }, { kind: 'dues', icon: HandCoins, title: ['বকেয়া', 'Unpaid fees'], text: ['কার কত বাকি, এখন', 'Who owes what, now'] },
  { kind: 'batches', dated: true, icon: Layers, title: ['ব্যাচের হিসাব', 'Fees by batch'], text: ['ধার্য, আদায়, বাকি', 'Billed, paid, due'] }, { kind: 'attendance', dated: true, icon: CalendarCheck, title: ['হাজিরা', 'Attendance'], text: ['কে কত দিন এসেছে', 'Who came how often'] },
  { kind: 'students', icon: Users, title: ['শিক্ষার্থীর তালিকা', 'Student list'], text: ['ফোন নম্বরসহ সবাই', 'Everyone, with phones'] },
];
export default function Reports() {
  const { t, n, lang, taka, date } = useI18n();
  const router = useRouter();
  const asked = useSearchParams().get('kind'), { kind, dated } = KINDS.find((k) => k.kind === asked) ?? KINDS[0]!;
  const [range, setRange] = useState(monthRange);
  const query = `kind=${kind}&lang=${lang}${dated ? `&${rangeQuery(range)}` : ''}`, ok = !dated || rangeOk(range);
  const q = useApi<ReportTable>(ok ? `/report?${query}` : null);
  const excel = useAction(() => download(`/report/excel?${query}`, `batchkhata-${kind}.xlsx`));
  const all = useAction(() => download('/export', `batchkhata-${dhakaDate(new Date())}.xlsx`));
  const show = (type: string, v: string | number | null) => (v === null || v === '' ? '-' : type === 'money' ? taka(Number(v)) : type === 'date' ? date(String(v)) : type === 'number' ? n(Number(v).toLocaleString('en-IN')) : /^\d+$/.test(String(v)) ? n(v) : v);
  const pick = (x: [string, string]) => t(x[0], x[1]);
  return (
    <Page wide title={t('রিপোর্ট', 'Reports')} sub={t('এখানে দেখুন, প্রিন্ট করুন বা এক্সেলে নিন', 'See it here, print it, or take it to Excel')} action={<><Button variant="outline" className="max-md:hidden" onClick={() => window.print()}><Printer />{t('প্রিন্ট', 'Print')}</Button><Busy busy={excel.isPending} disabled={!ok} onClick={() => excel.mutate()}>{!excel.isPending && <Download />}{t('এক্সেল', 'Excel')}</Busy></>}>
      <div role="tablist" aria-label={t('রিপোর্ট', 'Report')} className="no-print flex gap-2 overflow-x-auto p-0.5 max-lg:-mx-4 max-lg:px-4 lg:grid lg:grid-cols-5 lg:gap-3">{KINDS.map((k) => (
        <button key={k.kind} type="button" role="tab" aria-selected={kind === k.kind} onClick={() => router.replace(`/app/reports?kind=${k.kind}`, { scroll: false })} className={cn('surface flex shrink-0 items-center gap-3 p-3 text-left transition-shadow hover:shadow-lift', kind === k.kind && 'border-primary ring-1 ring-primary')}><span className={cn('grid size-9 shrink-0 place-items-center rounded-md bg-primary-soft text-primary', kind === k.kind && 'bg-primary text-white')}><k.icon className="size-[1.125rem]" /></span><span><b className="block leading-tight font-semibold whitespace-nowrap">{pick(k.title)}</b><span className="block text-sm text-muted-foreground max-lg:hidden">{pick(k.text)}</span></span></button>
      ))}</div>
      {dated && <div className="no-print"><RangePick value={range} onChange={setRange} /></div>}
      {ok && <Load q={q}>{(r) => (
        <section className="surface overflow-hidden"><div className="border-b px-4 py-3 lg:px-5"><h2 className="font-semibold">{r.title}</h2><p className="tnum text-sm text-muted-foreground">{r.dated && `${date(range.from)} – ${date(range.to)}, `}{t(`${n(r.rows.length)}টি সারি`, `${r.rows.length} rows`)}</p></div>
          <DataTable<Line> key={query} rows={r.rows.map((cells, k) => ({ id: String(k), cells }))} empty={t('এই সময়ে কিছু নেই।', 'Nothing in this period.')} cols={r.columns.map((c, k) => ({ label: c.label, num: c.type === 'money' || c.type === 'number', value: (x) => x.cells[k] ?? null, cell: (x) => show(c.type, x.cells[k] ?? null) }))}
            foot={r.rows.length && r.columns.some((c) => c.type === 'money' || c.type === 'number') ? r.columns.map((c, k) => (c.type === 'money' || c.type === 'number' ? show(c.type, r.rows.reduce((a, x) => a + Number(x[k] ?? 0), 0)) : k === 0 ? t('মোট', 'Total') : '')) : undefined} /></section>
      )}</Load>}
      <Card className="no-print flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold">{t('সব তথ্য একসাথে', 'Everything in one file')}</p><p className="text-sm text-muted-foreground">{t('শিক্ষার্থী, ফি, হাজিরা, ফল, এসএমএস, ইতিহাস', 'Students, fees, attendance, results, SMS, history')}</p></div><Busy variant="outline" busy={all.isPending} onClick={() => all.mutate()}>{!all.isPending && <Download />}{t('পুরো ব্যাকআপ নামান', 'Download full backup')}</Busy></Card>
    </Page>
  );
}
