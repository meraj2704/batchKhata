'use client';
import { useState } from 'react';
import { Load, Select } from '@/components/app/bits';
import { DataTable } from '@/components/admin/table';
import { ACTION, AdminPage, type Event } from '@/components/admin/ui';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

export default function ActivityPage() {
  const { taka, time } = useI18n();
  const [kind, setKind] = useState('');
  const q = useApi<Event[]>('/admin/activity');
  return (
    <AdminPage title="Activity log" sub="Account events in all centres, last 500. Student and fee records stay private to each centre." action={<Select aria-label="Event" className="w-52" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All events</option>{Object.entries(ACTION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}>
      <Load q={q}>{(rows) => <div className="surface overflow-hidden"><DataTable key={kind} rows={rows.filter((e) => !kind || e.action === kind)} href={(e) => `/admin/centres/${e.centreId}`} cols={[{ label: 'Centre', value: (e) => e.centre }, { label: 'Event', value: (e) => ACTION[e.action] ?? e.action }, { label: 'By', value: (e) => e.actor }, { label: 'Note', value: (e) => e.note }, { label: 'Amount', num: true, value: (e) => e.amountPaisa, cell: (e) => (e.amountPaisa === null ? '-' : taka(e.amountPaisa)) }, { label: 'Time', value: (e) => e.at, cell: (e) => time(e.at) }]} /></div>}</Load>
    </AdminPage>
  );
}
