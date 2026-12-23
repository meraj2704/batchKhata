'use client';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { PLANS, type Method, type Plan, type Role } from '@batchkhata/shared/client';
import { Confirm, Load, methodName } from '@/components/app/bits';
import { PayForm, TopupForm } from '@/components/admin/forms';
import { DataTable } from '@/components/admin/table';
import { ACTION, AdminPage, Kpi, Panel, StateBadge, useDay } from '@/components/admin/ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Access } from '@/lib/types';

interface Detail {
  id: string; name: string; area: string; plan: Plan; access: Access; smsBalancePaisa: number; createdAt: string; trialEndsAt: string; paidUntil: string | null; suspendedAt: string | null; suspendReason: string | null; activeStudents: number; batches: number;
  members: { id: string; name: string; role: Role; active: boolean; phone: string; email: string }[]; history: { id: string; at: string; action: string; actor: string }[]; sms: Record<string, number>;
  payments: { id: string; plan: Plan; startsAt: string; endsAt: string; amountPaisa: number; method: Method; trxId: string | null; note: string | null; createdAt: string }[]; ledger: { id: string; amountPaisa: number; note: string | null; createdAt: string }[];
}
const ROLE: Record<Role, string> = { OWNER: 'Owner', ASSISTANT: 'Office assistant', TEACHER: 'Teacher' };
export default function Centre() {
  const id = String(useParams().id);
  const i = useI18n(), { taka, time } = i;
  const day = useDay();
  const router = useRouter();
  const q = useApi<Detail>(`/admin/centres/${id}`);
  const [open, setOpen] = useState<'pay' | 'topup' | 'suspend' | 'delete' | null>(null);
  const [name, setName] = useState('');
  const suspend = useAction((reason: string) => api.post(`/admin/centres/${id}/suspend`, { suspended: !q.data!.suspendedAt, reason }), { done: 'Saved', onDone: () => setOpen(null) });
  const del = useAction(() => api.post(`/admin/centres/${id}/delete`, { confirmName: name }), { done: 'Centre deleted', onDone: () => router.replace('/admin/centres') });
  const sent = (c: Detail) => (c.sms.SENT ?? 0) + (c.sms.DELIVERED ?? 0);
  return <Load q={q}>{(c) => (
    <AdminPage title={<span className="flex flex-wrap items-center gap-2"><Link href="/admin/centres" aria-label="All centres" className="-ml-2 grid size-10 place-items-center rounded-md hover:bg-secondary"><ArrowLeft className="size-5" /></Link>{c.name}<StateBadge access={c.access} /></span>} sub={`${c.area}. Joined ${day(c.createdAt)}`}
      action={<><Button onClick={() => setOpen('pay')}>Record payment</Button><Button variant="outline" onClick={() => setOpen('topup')}>Change SMS balance</Button><Button variant="outline" onClick={() => setOpen('suspend')}>{c.suspendedAt ? 'Open again' : 'Suspend'}</Button>{c.access.state === 'READ_ONLY' && Date.parse(c.access.deleteAfter) < Date.now() && <Button variant="destructive" onClick={() => setOpen('delete')}>Delete centre</Button>}</>}>
      {c.suspendedAt && <p className="rounded-md border border-due/40 bg-card p-3 text-due">Suspended on {day(c.suspendedAt)}: {c.suspendReason}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Plan" value={PLANS[c.plan].name[1]} note={c.paidUntil ? `paid until ${day(c.paidUntil)}` : `trial ends ${day(c.trialEndsAt)}`} />
        <Kpi label="Active students" value={c.activeStudents} note={c.activeStudents > PLANS[c.plan].limit ? <span className="text-due">over the plan limit of {PLANS[c.plan].limit}</span> : `of ${PLANS[c.plan].limit}, in ${c.batches} ${c.batches === 1 ? 'batch' : 'batches'}`} />
        <Kpi label="SMS balance" value={taka(c.smsBalancePaisa)} note={`${sent(c)} sent, ${c.sms.FAILED ?? 0} failed`} />
        <Kpi label="Paid in total" value={taka(c.payments.reduce((a, p) => a + p.amountPaisa, 0))} note={`${c.payments.length} plan payments`} />
      </div>
      <Panel flush title="Plan payments"><DataTable rows={c.payments} empty="No payments yet." cols={[{ label: 'Received', value: (p) => p.createdAt, cell: (p) => day(p.createdAt) }, { label: 'Plan', value: (p) => PLANS[p.plan].name[1] }, { label: 'Period', value: (p) => p.startsAt, cell: (p) => `${day(p.startsAt)} to ${day(p.endsAt)}` }, { label: 'Method', value: (p) => methodName(i, p.method) }, { label: 'Reference', value: (p) => [p.trxId, p.note].filter(Boolean).join(', ') || null }, { label: 'Amount', num: true, value: (p) => p.amountPaisa, cell: (p) => <b>{taka(p.amountPaisa)}</b> }]} /></Panel>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel flush title="People"><ul className="divide-y">{c.members.map((m) => <li key={m.id} className="flex justify-between gap-3 px-4 py-2.5"><span className="min-w-0"><b className="font-medium">{m.name}</b><span className="block text-sm break-all text-muted-foreground">{m.email}</span></span><span className="tnum shrink-0 text-right text-sm">{ROLE[m.role]}{!m.active && ', off'}<a href={`tel:${m.phone}`} className="block font-medium text-primary hover:underline">{m.phone}</a></span></li>)}</ul></Panel>
        <Panel flush title="SMS top-ups">{!c.ledger.length ? <p className="p-6 text-center text-muted-foreground">No top-ups.</p> : <ul className="tnum divide-y">{c.ledger.map((l) => <li key={l.id} className="flex justify-between gap-3 px-4 py-2.5"><span>{day(l.createdAt)}<span className="block text-sm text-muted-foreground">{l.note ?? 'Trial credit'}</span></span><b>{taka(l.amountPaisa)}</b></li>)}</ul>}</Panel>
      </div>
      <Panel flush title="Account history" sub="Student and fee records are private to the centre and are not shown here">{!c.history.length ? <p className="p-6 text-center text-muted-foreground">Nothing yet.</p> : <ul className="divide-y">{c.history.map((h) => <li key={h.id} className="flex justify-between gap-3 px-4 py-2.5 text-sm"><span>{ACTION[h.action]}, {h.actor}</span><span className="tnum shrink-0 text-muted-foreground">{time(h.at)}</span></li>)}</ul>}</Panel>
      {open === 'pay' && <PayForm c={c} close={() => setOpen(null)} />}{open === 'topup' && <TopupForm c={c} close={() => setOpen(null)} />}
      <Confirm open={open === 'suspend'} onClose={() => setOpen(null)} reason danger={!c.suspendedAt} title={c.suspendedAt ? 'Open this centre again?' : 'Suspend this centre?'} action={c.suspendedAt ? 'Open again' : 'Suspend'} busy={suspend.isPending} onConfirm={(r) => suspend.mutate(r)}><p>{c.suspendedAt ? 'Members can use it again.' : 'Nobody in the centre can open it. The owner sees your reason.'}</p></Confirm>
      <Confirm open={open === 'delete'} onClose={() => setOpen(null)} danger title="Delete this centre for good?" action="Delete" busy={del.isPending} onConfirm={() => del.mutate()}><p>All students, payments and records are removed, and its payments leave the income reports. Download the income report first. This cannot be undone. Type the name: <b>{c.name}</b></p><Input aria-label="Centre name" value={name} onChange={(e) => setName(e.target.value)} /></Confirm>
    </AdminPage>
  )}</Load>;
}
