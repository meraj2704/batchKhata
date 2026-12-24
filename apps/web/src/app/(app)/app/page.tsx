'use client';
import { Banknote, CalendarCheck, Check, ClipboardList, HandCoins, Sparkles, Users, UserX } from 'lucide-react';
import Link from 'next/link';
import { dhakaHour } from '@batchkhata/shared/client';
import { Avatar, Load, methodName, Page, studentName } from '@/components/app/bits';
import { CollectionChart } from '@/components/app/collection-chart';
import { SampleButton } from '@/components/app/sample';
import { useCentre } from '@/components/app/shell';
import { Kpi, Panel, PanelLink } from '@/components/panel/panel';
import { Button } from '@/components/ui/button';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { AttendanceDay, Home } from '@/lib/types';
import { cn } from '@/lib/utils';

type Office = NonNullable<Home['office']>;
const row = 'flex min-h-15 items-center gap-3 px-4 py-2 lg:px-5';

function TodayClasses() {
  const { t, n } = useI18n();
  const q = useApi<AttendanceDay>('/attendance/day');
  const rows = q.data?.batches.filter((b) => b.scheduled) ?? [];
  return (
    <Panel flush title={t('আজকের ক্লাস', 'Classes today')} action={<PanelLink href="/app/attendance">{t('সব দেখুন', 'See all')}</PanelLink>}>
      {!rows.length ? <p className="p-6 text-center text-muted-foreground">{q.data ? t('আজ কোনো ক্লাস নেই।', 'No classes today.') : t('লোড হচ্ছে', 'Loading')}</p> : (
        <ul className="divide-y">{rows.map((b) => <li key={b.id} className={cn(row, 'justify-between')}><span className="min-w-0"><span className="block truncate font-medium">{b.name}</span><span className="block text-sm text-muted-foreground">{t(`${n(b.students.length)} জন`, `${b.students.length} students`)}</span></span><span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-sm font-medium', b.session ? 'bg-paid-soft text-paid' : 'bg-muted text-muted-foreground')}>{b.session ? t(`অনুপস্থিত ${n(b.session.absentIds.length)}`, `${b.session.absentIds.length} absent`) : t('হাজিরা বাকি', 'Not taken')}</span></li>)}</ul>
      )}
    </Panel>
  );
}
/** The first thing on the page: who, which day, how much of this month's fees is in, and the two jobs done most often. */
function Hero({ h }: { h: Home }) {
  const { t, n, taka, date, month } = useI18n();
  const { me, teacher, canWrite } = useCentre();
  const o = h.office, hour = dhakaHour(new Date());
  const hello = hour < 12 ? t('শুভ সকাল', 'Good morning') : hour < 15 ? t('শুভ দুপুর', 'Good afternoon') : hour < 18 ? t('শুভ বিকেল', 'Good afternoon') : t('শুভ সন্ধ্যা', 'Good evening');
  const share = o && o.billedPaisa > 0 ? Math.floor((o.billedPaidPaisa / o.billedPaisa) * 100) : null;
  return (
    <section className="relative overflow-hidden rounded-2xl aurora-strong text-white shadow-lift">
      <div aria-hidden className="absolute inset-0 grid-lines" />
      <div className="relative grid gap-5 p-5 md:grid-cols-[1fr_minmax(18rem,26rem)] md:items-center lg:p-7">
        <div className="space-y-4">
          <div><p className="text-white/85">{date(h.date)}</p><h1 className="text-2xl leading-tight font-bold break-words lg:text-3xl">{hello}, {me.user.name}</h1></div>
          {canWrite && <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button asChild size="lg" className="bg-white text-primary hover:bg-white/90"><Link href="/app/attendance"><CalendarCheck />{t('হাজিরা নিন', 'Take attendance')}</Link></Button>
            <Button asChild size="lg" className="border border-white/40 bg-white/12 text-white hover:bg-white/22">{teacher ? <Link href="/app/exams"><ClipboardList />{t('নম্বর দিন', 'Enter marks')}</Link> : <Link href="/app/dues"><HandCoins />{t('ফি জমা নিন', 'Collect a fee')}</Link>}</Button>
          </div>}
        </div>
        {o && share !== null && (
          <div className="rounded-xl border border-white/20 bg-white/12 p-4 backdrop-blur-sm lg:p-5">
            <div className="flex items-end justify-between gap-3"><div><p className="text-sm text-white/85">{t(`${month(h.month)}-এর বেতন আদায়`, `${month(h.month)} fees paid`)}</p><p className="tnum text-2xl leading-tight font-bold lg:text-3xl">{taka(o.billedPaidPaisa)}</p></div><p className="tnum text-2xl font-bold lg:text-3xl">{n(share)}%</p></div>
            <div role="progressbar" aria-label={t('এ মাসের বেতন আদায়', 'Fees paid this month')} aria-valuenow={share} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/22"><div className="h-full rounded-full bg-white" style={{ width: `${share}%` }} /></div>
            <p className="tnum mt-2 text-sm text-white/90">{t(`ধার্য ${taka(o.billedPaisa)}, বাকি ${taka(o.billedPaisa - o.billedPaidPaisa)}`, `${taka(o.billedPaisa)} billed, ${taka(o.billedPaisa - o.billedPaidPaisa)} to go`)}</p>
          </div>
        )}
      </div>
    </section>
  );
}
function FirstSteps({ o }: { o: Office }) {
  const { t, n } = useI18n();
  const steps = [
    { done: o.steps.batch, href: '/app/batches?new=1', label: t('একটি ব্যাচ যোগ করুন', 'Add a batch') }, { done: o.steps.students, href: '/app/students/new', label: t('শিক্ষার্থী যোগ করুন বা এক্সেল থেকে আনুন', 'Add students or import from Excel') },
    { done: o.steps.payment, href: '/app/dues', label: t('একটি ফি জমা নিন', 'Record one fee') }, { done: o.steps.invite, href: '/app/staff', label: t('একজন শিক্ষককে আমন্ত্রণ জানান', 'Invite a teacher') },
  ];
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return o.hasSample ? <div className="surface flex flex-wrap items-center justify-between gap-3 p-4"><p>{t('নমুনা তথ্য এখনও আছে, তাই হিসাবে মিশে যাচ্ছে।', 'Sample data is still here and mixes with your numbers.')}</p><SampleButton loaded /></div> : null;
  return (
    <Panel title={t('শুরু করার ধাপ', 'First steps')} sub={t(`${n(steps.length)}টির মধ্যে ${n(done)}টি হয়েছে`, `${done} of ${steps.length} done`)} action={<Sparkles aria-hidden className="size-5 text-primary" />}>
      <ol className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">{steps.map((s, k) => <li key={s.href}><Link href={s.href} className={cn('flex h-full min-h-14 items-center gap-3 rounded-lg border p-3 transition-colors hover:border-primary/50 hover:bg-primary-soft/50', s.done && 'bg-muted/60 text-muted-foreground')}><span className={cn('tnum grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary', s.done && 'bg-paid text-white')}>{s.done ? <Check className="size-4" /> : n(k + 1)}</span><span className={cn('font-medium', s.done && 'line-through')}>{s.label}</span></Link></li>)}</ol>
      {(o.hasSample || !o.steps.students) && <div className="mt-3"><SampleButton loaded={o.hasSample} /></div>}
    </Panel>
  );
}
function TopDues({ o }: { o: Office }) {
  const i = useI18n();
  const { t, n, taka } = i;
  const { canWrite } = useCentre();
  return (
    <Panel flush title={t('বেশি বাকি যাদের', 'Who owes most')} action={<PanelLink href="/app/dues">{t('সব দেখুন', 'See all')}</PanelLink>}>
      {!o.topDues.length ? <p className="p-6 text-center text-muted-foreground">{t('কারও কাছে কিছু বাকি নেই।', 'Nobody owes anything.')}</p> : (
        <ul className="divide-y">{o.topDues.map((s) => <li key={s.id} className={row}><Link href={`/app/students/${s.id}`} className="flex min-w-0 flex-1 items-center gap-3"><Avatar name={studentName(s, i)} /><span className="min-w-0"><span className="block truncate font-medium">{studentName(s, i)}</span><span className="block text-sm text-muted-foreground">{t(`${n(s.fees)}টি বেতন বাকি`, `${s.fees} unpaid ${s.fees === 1 ? 'fee' : 'fees'}`)}</span></span></Link><span className="tnum font-bold text-due">{taka(s.duePaisa)}</span>{canWrite && <Button asChild size="sm" variant="outline"><Link href={`/app/pay?student=${s.id}`}>{t('জমা', 'Collect')}</Link></Button>}</li>)}</ul>
      )}
    </Panel>
  );
}
function Recent({ o }: { o: Office }) {
  const i = useI18n();
  const { t, taka, time } = i;
  const { owner } = useCentre();
  return (
    <Panel flush title={owner ? t('শেষ জমা', 'Latest payments') : t('আপনার শেষ জমা', 'Your latest payments')} action={<PanelLink href="/app/cash">{t('দৈনিক জমা', 'Daily cash')}</PanelLink>}>
      {!o.recent.length ? <p className="p-6 text-center text-muted-foreground">{t('এখনও কোনো জমা নেই।', 'No payments yet.')}</p> : (
        <ul className="divide-y">{o.recent.slice(0, 5).map((p) => <li key={p.id}><Link href={`/app/receipt?id=${p.id}`} className={cn(row, 'hover:bg-muted/60')}><span className="min-w-0 flex-1"><span className="block truncate font-medium">{studentName(p.student, i)}</span><span className="block truncate text-sm text-muted-foreground">{methodName(i, p.method)}, {time(p.createdAt)}</span></span><span className={cn('tnum shrink-0 font-bold', p.amountPaisa < 0 ? 'text-due' : 'text-paid')}>{taka(p.amountPaisa)}</span></Link></li>)}</ul>
      )}
    </Panel>
  );
}
export default function HomePage() {
  const { t, n, taka } = useI18n();
  const { owner, canWrite } = useCentre();
  const q = useApi<Home>('/home');
  return (
    <Page wide>
      <Load q={q}>{(h) => {
        const o = h.office;
        const started = !!o && (o.steps.batch || o.steps.students || o.hasSample);
        return (
          <>
            <Hero h={h} />
            {o && owner && canWrite && !started && <FirstSteps o={o} />}
            <div className={cn('grid gap-3 lg:gap-4', o && 'grid-cols-2 xl:grid-cols-4')}>
              {o && <Kpi href="/app/dues" icon={HandCoins} tint="bg-due-soft text-due" tone="text-due" label={t('মোট বাকি', 'Total due')} value={taka(o.duePaisa)} note={t(`${n(o.studentsDue)} জন শিক্ষার্থী`, `${o.studentsDue} students`)} />}
              {o && <Kpi href="/app/cash" icon={Banknote} tint="bg-paid-soft text-paid" tone="text-paid" label={t('এ মাসে জমা', 'Collected this month')} value={taka(o.collectedPaisa)} change={o.collectedBeforePaisa > 0 ? o.collectedPaisa / o.collectedBeforePaisa - 1 : null} note={o.collectedBeforePaisa > 0 ? t('গত মাসের একই সময়ের চেয়ে', 'vs same days last month') : owner ? t(`আজ ${taka(o.todayPaisa)}`, `${taka(o.todayPaisa)} today`) : ''} />}
              <Kpi href="/app/attendance" icon={UserX} tint="bg-warn-bg text-warn" label={t('আজ অনুপস্থিত', 'Absent today')} value={n(h.absentToday)} note={t(`${n(h.batches)}টির মধ্যে ${n(h.attendanceDone)}টি ব্যাচের হাজিরা হয়েছে`, `${h.attendanceDone} of ${h.batches} batches marked`)} />
              {o && <Kpi href="/app/students" icon={Users} label={t('শিক্ষার্থী', 'Students')} value={n(o.activeStudents)} note={t(`এ মাসে নতুন ${n(o.newStudents)} জন`, `${o.newStudents} new this month`)} />}
            </div>
            {o && owner && canWrite && started && <FirstSteps o={o} />}
            <div className={cn('grid items-start gap-4 lg:gap-5', o && 'lg:grid-cols-2 xl:grid-cols-3')}>
              {o && o.trend.some((m) => m.collectedPaisa > 0) && <div className="min-w-0 xl:col-span-2"><CollectionChart data={o.trend} more={owner} /></div>}
              <TodayClasses />
            </div>
            {o && started && <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5"><TopDues o={o} /><Recent o={o} /></div>}
          </>
        );
      }}</Load>
    </Page>
  );
}
