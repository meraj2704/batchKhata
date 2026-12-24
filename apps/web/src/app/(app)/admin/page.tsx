'use client';
import { Building2, GraduationCap, MessageSquare, Repeat, Wallet } from 'lucide-react';
import Link from 'next/link';
import type { AccessState } from '@batchkhata/shared/client';
import { Load } from '@/components/app/bits';
import { BarList, Columns } from '@/components/panel/charts';
import { type Overview, useAttention } from '@/components/admin/overview';
import { ACTION, AdminPage, Kpi, Panel, PanelLink, STATE } from '@/components/admin/ui';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

export default function Dashboard() {
  const { taka, month, time } = useI18n();
  const say = useAttention();
  const q = useApi<Overview>('/admin/overview');
  return <Load q={q}>{(o) => (
    <AdminPage title="Dashboard" sub={month(o.month)}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5 [&>*:last-child:nth-child(odd)]:max-md:col-span-2">
        <Kpi label="Income this month" icon={Wallet} href="/admin/payments" value={taka(o.incomePaisa)} change={o.incomeBeforePaisa > 0 ? o.incomePaisa / o.incomeBeforePaisa - 1 : null} note={o.incomeBeforePaisa > 0 ? 'vs same days last month' : 'plans and SMS'} />
        <Kpi label="Monthly recurring" icon={Repeat} href="/admin/analytics" value={taka(Math.round(o.mrrPaisa / 100) * 100)} note={`${o.states.ACTIVE} on a plan`} />
        <Kpi label="Centres" icon={Building2} href="/admin/centres" value={o.centres} note={`${o.newCentres} new this month`} />
        <Kpi label="Active students" icon={GraduationCap} href="/admin/centres" value={o.activeStudents.toLocaleString('en-IN')} note="in all centres" />
        <Kpi label="SMS this month" icon={MessageSquare} href="/admin/sms" value={o.smsParts.toLocaleString('en-IN')} note={o.smsTestMode ? 'test mode, not really sent' : `${o.smsFailed} failed`} />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Columns className="xl:col-span-2" title="Income" sub="Taka received from centres, last 6 months" series={['Plans', 'SMS balance']} format={(v) => taka(Math.round(v * 100))} data={o.trend.map((x) => ({ key: x.month, label: month(x.month).slice(0, 3), full: month(x.month), values: [x.planPaisa / 100, x.smsPaisa / 100] }))} />
        <Panel title="Centres by state" action={<PanelLink href="/admin/centres">All centres</PanelLink>}><BarList rows={(['ACTIVE', 'TRIAL', 'GRACE', 'READ_ONLY', 'SUSPENDED'] as AccessState[]).map((s) => ({ label: STATE[s], value: o.states[s], href: `/admin/centres?state=${s}` }))} /></Panel>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel flush title="Needs attention" sub={o.attentionCount ? `${o.attentionCount} to call or remind` : undefined} action={<PanelLink href="/admin/reports?kind=renewals">Renewals</PanelLink>}>
          {!o.attention.length ? <p className="p-6 text-center text-muted-foreground">All good. Nothing to follow up.</p> : <ul className="divide-y">{o.attention.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5"><span className="min-w-0"><Link href={`/admin/centres/${a.id}`} className="font-medium text-primary hover:underline">{a.name}</Link><span className="block text-sm text-muted-foreground">{say(a)}</span></span>{a.phone && <a href={`tel:${a.phone}`} className="tnum shrink-0 text-right text-sm"><span className="block">{a.owner}</span><span className="font-medium text-primary hover:underline">{a.phone}</span></a>}</li>)}</ul>}
        </Panel>
        <Panel flush title="Recent activity" action={<PanelLink href="/admin/activity">See all</PanelLink>}>
          {!o.activity.length ? <p className="p-6 text-center text-muted-foreground">Nothing yet.</p> : <ul className="divide-y">{o.activity.map((e) => <li key={e.id} className="flex items-start justify-between gap-3 px-4 py-2.5"><span className="min-w-0"><Link href={`/admin/centres/${e.centreId}`} className="font-medium text-primary hover:underline">{e.centre}</Link><span className="block text-sm text-muted-foreground">{ACTION[e.action]}, {e.actor}</span></span><span className="tnum shrink-0 text-right text-sm"><span className="text-muted-foreground">{time(e.at)}</span>{e.amountPaisa !== null && <b className="block">{taka(e.amountPaisa)}</b>}</span></li>)}</ul>}
        </Panel>
      </div>
    </AdminPage>
  )}</Load>;
}
