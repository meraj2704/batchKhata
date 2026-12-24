'use client';
import { Building2, CalendarClock, Download, MessageSquare, Printer, Wallet } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { toast } from 'sonner';
import { Load } from '@/components/app/bits';
import { aheadRange, pastRange, RangePick, rangeOk, rangeQuery } from '@/components/panel/range';
import { DataTable } from '@/components/panel/table';
import { AdminPage } from '@/components/admin/ui';
import { Button } from '@/components/ui/button';
import { download, errorText } from '@/lib/api';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const KINDS = [
  { kind: 'revenue', title: 'Income', text: 'Every payment received', icon: Wallet }, { kind: 'renewals', title: 'Renewals due', text: 'Trials and plans that end soon', icon: CalendarClock },
  { kind: 'centres', title: 'Centres', text: 'Full customer list', icon: Building2 }, { kind: 'sms', title: 'SMS usage', text: 'Sent, failed and charged', icon: MessageSquare },
];
interface Report { title: string; dated: boolean; columns: { label: string; type: 'text' | 'date' | 'money' | 'number' }[]; rows: (string | number | null)[][] }
interface Line { id: string; cells: (string | number | null)[] }
function Reports() {
  const { taka, date } = useI18n();
  const router = useRouter();
  const asked = useSearchParams().get('kind'), kind = KINDS.some((k) => k.kind === asked) ? asked! : 'revenue';
  const [past, setPast] = useState(pastRange), [ahead, setAhead] = useState(aheadRange);
  const isAhead = kind === 'renewals', range = isAhead ? ahead : past;
  const q = useApi<Report>(rangeOk(range) ? `/admin/reports/${kind}?${rangeQuery(range)}` : null);
  const excel = () => download(`/admin/reports/${kind}/excel?${rangeQuery(range)}`, `batchkhata-${kind}.xlsx`).catch((e) => toast.error(errorText(e, 'en')));
  const show = (type: string, v: string | number | null) => (v === null || v === '' ? '-' : type === 'money' ? taka(Number(v)) : type === 'date' ? date(String(v)) : type === 'number' ? Number(v).toLocaleString('en-IN') : v);
  return (
    <AdminPage title="Reports" sub="See it here, print it, or take it to Excel" action={<><Button variant="outline" onClick={() => window.print()}><Printer />Print</Button><Button onClick={excel} disabled={!rangeOk(range)}><Download />Excel</Button></>}>
      <div role="tablist" aria-label="Report" className="no-print grid grid-cols-2 gap-3 lg:grid-cols-4">{KINDS.map((k) => <button key={k.kind} type="button" role="tab" aria-selected={kind === k.kind} onClick={() => router.replace(`/admin/reports?kind=${k.kind}`, { scroll: false })} className={cn('flex items-start gap-3 surface p-3 text-left hover:border-primary/50', kind === k.kind && 'border-primary ring-1 ring-primary')}><k.icon className="mt-0.5 size-5 shrink-0 text-primary" /><span><b className="block font-medium">{k.title}</b><span className="block text-sm text-muted-foreground">{k.text}</span></span></button>)}</div>
      {kind !== 'centres' && <div className="no-print"><RangePick ahead={isAhead} value={range} onChange={isAhead ? setAhead : setPast} /></div>}
      <Load q={q}>{(r) => (
        <section className="surface"><div className="border-b px-4 py-3"><h2 className="font-semibold">{r.title}</h2><p className="tnum text-sm text-muted-foreground">{r.dated && `${date(range.from)} to ${date(range.to)}, `}{r.rows.length} rows</p></div>
          <DataTable<Line> key={`${kind}${rangeQuery(range)}`} rows={r.rows.map((cells, i) => ({ id: String(i), cells }))} empty="Nothing in this period." cols={r.columns.map((c, i) => ({ label: c.label, num: c.type === 'money' || c.type === 'number', value: (x) => x.cells[i] ?? null, cell: (x) => show(c.type, x.cells[i] ?? null) }))}
            foot={r.rows.length ? r.columns.map((c, i) => (c.type === 'money' || c.type === 'number' ? show(c.type, r.rows.reduce((a, x) => a + Number(x[i] ?? 0), 0)) : i === 0 ? 'Total' : '')) : undefined} /></section>
      )}</Load>
    </AdminPage>
  );
}
export default function Page() { return <Suspense><Reports /></Suspense>; }
