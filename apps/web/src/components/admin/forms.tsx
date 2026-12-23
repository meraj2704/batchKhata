'use client';
import { useState, type ReactNode } from 'react';
import { parseTaka, PLAN_KEYS, PLANS, type Method, type Plan } from '@batchkhata/shared/client';
import { Busy, Field, MethodPick, MoneyInput, Select, takaText } from '@/components/app/bits';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAction } from '@/lib/data';
import { uuid } from '@/lib/utils';

type Target = { id: string; name: string; plan: Plan };
function Popup({ title, close, children }: { title: string; close: () => void; children: ReactNode }) { return <Dialog open onOpenChange={(o) => !o && close()}><DialogContent aria-describedby={undefined}><DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>{children}</DialogContent></Dialog>; }
export function PayForm({ c, close }: { c: Target; close: () => void }) {
  const [f, set] = useState({ plan: c.plan, months: '1', amount: takaText(PLANS[c.plan].monthly), method: 'BKASH' as Method, trxId: '', note: '' });
  const [key] = useState(() => uuid());
  const pick = (plan: Plan, months: string) => set({ ...f, plan, months, amount: takaText(Number(months) === 12 ? PLANS[plan].yearly : PLANS[plan].monthly * Number(months)) });
  const m = useAction(() => api.post(`/admin/centres/${c.id}/payments`, { plan: f.plan, months: Number(f.months), amountPaisa: parseTaka(f.amount) ?? -1, method: f.method, trxId: f.trxId || null, note: f.note || null, key }), { done: 'Payment recorded', onDone: close });
  return <Popup title={`Payment from ${c.name}`} close={close}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}><div className="grid grid-cols-2 gap-3"><Field label="Plan"><Select value={f.plan} onChange={(e) => pick(e.target.value as Plan, f.months)}>{PLAN_KEYS.map((p) => <option key={p} value={p}>{PLANS[p].name[1]}, up to {PLANS[p].limit}</option>)}</Select></Field><Field label="Months"><Select value={f.months} onChange={(e) => pick(f.plan, e.target.value)}>{[1, 2, 3, 6, 12].map((x) => <option key={x} value={x}>{x === 12 ? '12 (yearly price)' : x}</option>)}</Select></Field></div><Field label="Amount received" hint="Use 0 for a free referral month"><MoneyInput value={f.amount} onChange={(amount) => set({ ...f, amount })} /></Field><MethodPick value={f.method} onChange={(method) => set({ ...f, method })} /><Field label="Transaction ID"><Input value={f.trxId} onChange={(e) => set({ ...f, trxId: e.target.value })} /></Field><Field label="Note"><Input value={f.note} onChange={(e) => set({ ...f, note: e.target.value })} /></Field><Busy busy={m.isPending} className="w-full">Record payment</Busy></form></Popup>;
}
export function TopupForm({ c, close }: { c: Target; close: () => void }) {
  const [f, set] = useState({ amount: '', note: '', minus: false });
  const [key] = useState(() => uuid());
  const m = useAction(() => api.post(`/admin/centres/${c.id}/sms`, { amountPaisa: (parseTaka(f.amount) ?? 0) * (f.minus ? -1 : 1), note: f.note, key }), { done: 'Balance changed', onDone: close });
  return <Popup title={`SMS balance of ${c.name}`} close={close}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}><Field label="Change"><Select value={f.minus ? 'minus' : 'plus'} onChange={(e) => set({ ...f, minus: e.target.value === 'minus' })}><option value="plus">Top up</option><option value="minus">Take off (correction)</option></Select></Field><Field label="Amount"><MoneyInput required value={f.amount} onChange={(amount) => set({ ...f, amount })} /></Field><Field label="Note" hint="For example the bKash transaction ID. The owner sees this."><Input required value={f.note} onChange={(e) => set({ ...f, note: e.target.value })} /></Field><Busy busy={m.isPending} className="w-full">Save</Busy></form></Popup>;
}
