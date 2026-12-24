'use client';
import { useState } from 'react';
import { PLANS, type Method, type Plan } from '@batchkhata/shared/client';
import { Load, methodName, Select } from '@/components/app/bits';
import { pastRange, RangePick, rangeOk, rangeQuery } from '@/components/panel/range';
import { DataTable } from '@/components/panel/table';
import { AdminPage, Kpi, PanelLink, useDay } from '@/components/admin/ui';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

interface Row { id: string; at: string; centreId: string; centre: string; kind: 'PLAN' | 'SMS'; plan: Plan | null; endsAt: string | null; method: Method | null; note: string | null; amountPaisa: number }
export default function Payments() {
  const i = useI18n(), { taka } = i;
  const day = useDay();
  const [range, setRange] = useState(pastRange), [kind, setKind] = useState('');
  const q = useApi<Row[]>(rangeOk(range) ? `/admin/payments?${rangeQuery(range)}` : null);
  const sum = (rows: Row[], k?: string) => rows.reduce((a, r) => (!k || r.kind === k ? a + r.amountPaisa : a), 0);
  return (
    <AdminPage title="Payments" sub="Money received from centres. To record a payment, open the centre." action={<PanelLink href="/admin/reports">Download as Excel</PanelLink>}>
      <div className="flex flex-col gap-2 sm:flex-row"><RangePick value={range} onChange={setRange} /><Select aria-label="Payment for" className="sm:w-44" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Plans and SMS</option><option value="PLAN">Plans only</option><option value="SMS">SMS only</option></Select></div>
      <Load q={q}>{(all) => { const rows = all.filter((r) => !kind || r.kind === kind); return <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 [&>*:last-child:nth-child(odd)]:max-md:col-span-2"><Kpi label="Total" value={taka(sum(all))} note={`${all.length} payments`} /><Kpi label="Plans" value={taka(sum(all, 'PLAN'))} /><Kpi label="SMS balance" value={taka(sum(all, 'SMS'))} note="after corrections" /></div>
        <div className="surface overflow-hidden"><DataTable key={`${kind}${rangeQuery(range)}`} rows={rows} href={(r) => `/admin/centres/${r.centreId}`} empty="No payments in this period." cols={[
          { label: 'Centre', value: (r) => r.centre }, { label: 'Date', value: (r) => r.at, cell: (r) => day(r.at) },
          { label: 'For', value: (r) => r.kind, cell: (r) => (r.plan ? `${PLANS[r.plan].name[1]} plan until ${day(r.endsAt)}` : 'SMS balance') },
          { label: 'Method', value: (r) => (r.method ? methodName(i, r.method) : null) }, { label: 'Reference', value: (r) => r.note },
          { label: 'Amount', num: true, value: (r) => r.amountPaisa, cell: (r) => <b className={r.amountPaisa < 0 ? 'text-due' : ''}>{taka(r.amountPaisa)}</b> },
        ]} /></div>
      </>; }}</Load>
    </AdminPage>
  );
}
