'use client';
import { Load } from '@/components/app/bits';
import { DataTable } from '@/components/panel/table';
import { AdminPage, Kpi, Panel } from '@/components/admin/ui';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

interface Sms { month: string; testMode: boolean; queued: number; stuck: number; rows: { id: string; name: string; balancePaisa: number; low: boolean; sent: number; parts: number; failed: number; noBalance: number; usedPaisa: number }[] }
export default function SmsPage() {
  const { taka, month } = useI18n();
  const q = useApi<Sms>('/admin/sms');
  return <Load q={q}>{(s) => {
    const sum = (k: 'balancePaisa' | 'sent' | 'parts' | 'failed' | 'usedPaisa') => s.rows.reduce((a, r) => a + r[k], 0), tried = sum('sent') + sum('failed');
    return (
      <AdminPage title="SMS" sub={month(s.month)}>
        {s.testMode && <p className="rounded-md border border-warn/40 bg-warn-bg p-3 text-warn">Test mode: no real SMS leaves the system.</p>}
        {s.stuck > 0 && <p role="alert" className="rounded-md border border-due/40 bg-card p-3 text-due">{s.stuck} SMS have waited more than 15 minutes. Check the gateway and the worker.</p>}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Kpi label="Sent" value={sum('sent').toLocaleString('en-IN')} note={`${sum('parts').toLocaleString('en-IN')} SMS parts`} /><Kpi label="Success rate" value={tried ? `${((sum('sent') / tried) * 100).toFixed(1)}%` : '-'} note={`${sum('failed')} failed`} /><Kpi label="Charged to centres" value={taka(sum('usedPaisa'))} note={`${s.queued} waiting to go`} /><Kpi label="Balance held" value={taka(sum('balancePaisa'))} note="not used yet" /></div>
        <Panel flush title="By centre" sub="Lowest balance first"><DataTable rows={s.rows} href={(r) => `/admin/centres/${r.id}`} empty="No centres yet." cols={[{ label: 'Centre', value: (r) => r.name }, { label: 'Balance', num: true, value: (r) => r.balancePaisa, cell: (r) => <span className={r.low ? 'font-medium text-due' : ''}>{taka(r.balancePaisa)}{r.low && ', low'}</span> }, { label: 'Sent', num: true, value: (r) => r.sent }, { label: 'Parts', num: true, value: (r) => r.parts }, { label: 'Failed', num: true, value: (r) => r.failed }, { label: 'No balance', num: true, value: (r) => r.noBalance }, { label: 'Charged', num: true, value: (r) => r.usedPaisa, cell: (r) => taka(r.usedPaisa) }]} /></Panel>
      </AdminPage>
    );
  }}</Load>;
}
