'use client';
import { useState } from 'react';
import { PLANS, type AccessState, type Plan } from '@batchkhata/shared/client';
import { Load, Select } from '@/components/app/bits';
import { BarList, Columns } from '@/components/panel/charts';
import { AdminPage, Kpi, Panel, STATE } from '@/components/admin/ui';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

interface A {
  income: { month: string; planPaisa: number; smsPaisa: number }[]; growth: { month: string; newCentres: number; centres: number; students: number; mrrPaisa: number; smsOk: number; smsFailed: number }[];
  totalPaisa: number; mrrPaisa: number; paying: number; perPayingPaisa: number; trialsEnded: number; trialsPaid: number; lapsed: number; smsOk: number; smsFailed: number;
  plans: { plan: Plan; centres: number }[]; states: { state: AccessState; centres: number }[]; smsTypes: { type: string; count: number }[]; top: { id: string; name: string; students: number }[];
}
const SMS: Record<string, string> = { ABSENCE: 'Absence', RECEIPT: 'Receipt', REMINDER: 'Fee reminder', RESULT: 'Exam result', NOTICE: 'Notice' };
export default function Analytics() {
  const { taka, month } = useI18n();
  const [months, setMonths] = useState('6');
  const q = useApi<A>(`/admin/analytics?months=${months}`);
  const count = (v: number) => v.toLocaleString('en-IN'), money = (v: number) => taka(Math.round(v * 100));
  return (
    <AdminPage title="Analytics" sub="How the business is growing" action={<Select aria-label="Period" className="w-44" value={months} onChange={(e) => setMonths(e.target.value)}>{['3', '6', '12', '24'].map((m) => <option key={m} value={m}>Last {m} months</option>)}</Select>}>
      <Load q={q}>{(a) => {
        const points = <T extends { month: string }>(rows: T[], f: (x: T) => number[]) => rows.map((x) => ({ key: x.month, label: month(x.month).slice(0, 3), full: month(x.month), values: f(x) }));
        return <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5 [&>*:last-child:nth-child(odd)]:max-md:col-span-2">
            <Kpi label={`Income, ${months} months`} value={taka(a.totalPaisa)} note="plans and SMS" />
            <Kpi label="Monthly recurring" value={taka(Math.round(a.mrrPaisa / 100) * 100)} note={`from ${a.paying} paying centres`} />
            <Kpi label="Per paying centre" value={a.paying ? taka(Math.round(a.perPayingPaisa / 100) * 100) : '-'} note="a month" />
            <Kpi label="Trial to paid" value={a.trialsEnded ? `${Math.round((a.trialsPaid / a.trialsEnded) * 100)}%` : '-'} note={`${a.trialsPaid} of ${a.trialsEnded} decided, all time`} />
            <Kpi label="Paid, then stopped" value={a.lapsed} note="expired and not renewed" />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Columns title="Income" sub="Taka received from centres" series={['Plans', 'SMS balance']} format={money} data={points(a.income, (x) => [x.planPaisa / 100, x.smsPaisa / 100])} />
            <Columns title="Monthly recurring income" sub="Value of running plans at the end of each month" series={['Recurring']} format={money} data={points(a.growth, (x) => [x.mrrPaisa / 100])} />
            <Columns title="New centres" sub="Created in each month" series={['New centres']} format={count} data={points(a.growth, (x) => [x.newCentres])} />
            <Columns title="Active students" sub="All centres, at the end of each month" series={['Students']} format={count} data={points(a.growth, (x) => [x.students])} />
            <Columns className="lg:col-span-2" title="SMS" sub={`${count(a.smsOk)} sent, ${count(a.smsFailed)} failed`} series={['Sent', 'Failed']} format={count} data={points(a.growth, (x) => [x.smsOk, x.smsFailed])} />
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Panel title="Centres by plan"><BarList rows={a.plans.map((p) => ({ label: PLANS[p.plan].name[1], value: p.centres, href: `/admin/centres?plan=${p.plan}` }))} /></Panel>
            <Panel title="Centres by state"><BarList rows={a.states.map((s) => ({ label: STATE[s.state], value: s.centres, href: `/admin/centres?state=${s.state}` }))} /></Panel>
            <Panel title="SMS by type"><BarList rows={a.smsTypes.map((s) => ({ label: SMS[s.type] ?? s.type, value: s.count }))} /></Panel>
            <Panel title="Largest centres" sub="Active students"><BarList rows={a.top.map((c) => ({ label: c.name, value: c.students, href: `/admin/centres/${c.id}` }))} /></Panel>
          </div>
        </>;
      }}</Load>
    </AdminPage>
  );
}
