'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { localPhone, PLAN_KEYS, PLANS, type AccessState, type Plan } from '@batchkhata/shared/client';
import { Load, Select } from '@/components/app/bits';
import { DataTable } from '@/components/panel/table';
import { AdminPage, STATE, StateBadge, useDay } from '@/components/admin/ui';
import { Input } from '@/components/ui/input';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Access } from '@/lib/types';

interface Row { id: string; name: string; area: string; plan: Plan; access: Access; activeStudents: number; smsBalancePaisa: number; createdAt: string; lastUsedAt: string | null; owner: null | { name: string; phone: string; email: string } }
function Centres() {
  const { taka } = useI18n();
  const day = useDay();
  const router = useRouter(), p = useSearchParams();
  const [find, state, plan] = ['q', 'state', 'plan'].map((k) => p.get(k) ?? '') as [string, string, string];
  /** Filters live in the address, so the header search, the dashboard links and Back all work. */
  const set = (k: string, v: string) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); router.replace(`/admin/centres?${n}`, { scroll: false }); };
  const q = useApi<Row[]>('/admin/centres');
  const low = find.trim().toLowerCase();
  const match = (c: Row) => (!state || c.access.state === state) && (!plan || c.plan === plan) && `${c.name} ${c.area} ${c.owner?.name} ${c.owner?.email} ${c.owner?.phone} ${localPhone(c.owner?.phone ?? '')}`.toLowerCase().includes(low);
  return (
    <AdminPage title="Centres" sub="Every coaching centre on BatchKhata">
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]"><Input type="search" aria-label="Search" placeholder="Name, area, owner, email or phone" value={find} onChange={(e) => set('q', e.target.value)} /><Select aria-label="State" className="sm:w-40" value={state} onChange={(e) => set('state', e.target.value)}><option value="">All states</option>{(Object.keys(STATE) as AccessState[]).map((s) => <option key={s} value={s}>{STATE[s]}</option>)}</Select><Select aria-label="Plan" className="sm:w-40" value={plan} onChange={(e) => set('plan', e.target.value)}><option value="">All plans</option>{PLAN_KEYS.map((x) => <option key={x} value={x}>{PLANS[x].name[1]}</option>)}</Select></div>
      <Load q={q}>{(rows) => <div className="surface overflow-hidden"><DataTable key={`${low}${state}${plan}`} rows={rows.filter(match)} href={(c) => `/admin/centres/${c.id}`} empty="No centre matches." cols={[
        { label: 'Centre', value: (c) => c.name }, { label: 'Area', value: (c) => c.area },
        { label: 'Owner', value: (c) => c.owner?.name ?? null, cell: (c) => <>{c.owner?.name ?? '-'}<span className="block text-xs text-muted-foreground">{c.owner?.phone}</span></> },
        { label: 'Plan', value: (c) => PLANS[c.plan].limit, cell: (c) => PLANS[c.plan].name[1] },
        { label: 'State', value: (c) => STATE[c.access.state], cell: (c) => <StateBadge access={c.access} /> },
        { label: 'Students', num: true, value: (c) => c.activeStudents, cell: (c) => <span className={c.activeStudents > PLANS[c.plan].limit ? 'font-medium text-due' : ''}>{c.activeStudents} / {PLANS[c.plan].limit}</span> },
        { label: 'SMS balance', num: true, value: (c) => c.smsBalancePaisa, cell: (c) => taka(c.smsBalancePaisa) },
        { label: 'Last used', value: (c) => c.lastUsedAt, cell: (c) => day(c.lastUsedAt) }, { label: 'Joined', value: (c) => c.createdAt, cell: (c) => day(c.createdAt) },
      ]} /></div>}</Load>
    </AdminPage>
  );
}
export default function Page() { return <Suspense><Centres /></Suspense>; }
