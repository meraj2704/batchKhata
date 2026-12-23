'use client';
import { Banknote, CalendarCheck, Check, HandCoins, UserPlus, UserX, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Card, Load, Page } from '@/components/app/bits';
import { CollectionChart } from '@/components/app/collection-chart';
import { SampleButton } from '@/components/app/sample';
import { useCentre } from '@/components/app/shell';
import { Button } from '@/components/ui/button';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { AttendanceDay, Home } from '@/lib/types';
import { cn } from '@/lib/utils';

const Stat = ({ label, note, value, href, tone, icon: Icon, tint }: { label: string; note: string; value: string; href: string; tone?: string; icon: LucideIcon; tint: string }) => (
  <Link href={href} className="surface min-w-0 p-4 transition-shadow hover:shadow-lift lg:p-5"><span className="flex items-center justify-between gap-2"><span className="text-sm font-medium text-muted-foreground">{label}</span><span className={cn('grid size-9 shrink-0 place-items-center rounded-md', tint)}><Icon className="size-[1.125rem]" /></span></span><span className={cn('tnum mt-1 block text-2xl leading-tight font-bold sm:text-3xl', tone)}>{value}</span><span className="tnum mt-1 block text-sm text-muted-foreground">{note}</span></Link>
);
function TodayClasses() {
  const { t, n } = useI18n();
  const q = useApi<AttendanceDay>('/attendance/day');
  const rows = q.data?.batches.filter((b) => b.scheduled) ?? [];
  if (!rows.length) return null;
  return (
    <Card className="overflow-hidden p-0"><div className="flex min-h-14 items-center justify-between gap-3 px-4 pt-2 lg:px-5"><h2 className="text-lg font-semibold">{t('আজকের ক্লাস', 'Classes today')}</h2><Link href="/app/attendance" className="py-2 text-sm font-semibold text-primary hover:underline">{t('সব দেখুন', 'See all')}</Link></div>
      <ul className="divide-y">{rows.map((b) => <li key={b.id} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 lg:px-5"><span className="min-w-0"><span className="block truncate font-medium">{b.name}</span><span className="block text-sm text-muted-foreground">{t(`${n(b.students.length)} জন`, `${b.students.length} students`)}</span></span><span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-sm font-medium', b.session ? 'bg-paid-soft text-paid' : 'bg-muted text-muted-foreground')}>{b.session ? t(`অনুপস্থিত ${n(b.session.absentIds.length)}`, `${b.session.absentIds.length} absent`) : t('হাজিরা বাকি', 'Not taken')}</span></li>)}</ul></Card>
  );
}
function Quick({ teacher }: { teacher: boolean }) {
  const { t } = useI18n();
  return <div className="grid grid-cols-2 gap-2 md:flex"><Button asChild size="lg"><Link href="/app/attendance"><CalendarCheck />{t('হাজিরা নিন', 'Take attendance')}</Link></Button>{teacher ? <Button asChild size="lg" variant="outline"><Link href="/app/exams">{t('নম্বর দিন', 'Enter marks')}</Link></Button> : <Button asChild size="lg" variant="outline"><Link href="/app/dues"><HandCoins />{t('ফি জমা নিন', 'Collect a fee')}</Link></Button>}</div>;
}
export default function HomePage() {
  const { t, n, taka, date, month } = useI18n();
  const { me, owner, teacher, canWrite } = useCentre();
  const q = useApi<Home>('/home');
  return (
    <Page wide title={t(`স্বাগতম, ${me.user.name}`, `Welcome, ${me.user.name}`)} sub={q.data && date(q.data.date)} action={canWrite && <div className="hidden lg:block"><Quick teacher={teacher} /></div>}>
      <Load q={q}>{(h) => {
        const o = h.office;
        const steps = o && owner && canWrite ? [
          { done: o.steps.batch, href: '/app/batches?new=1', label: t('একটি ব্যাচ যোগ করুন', 'Add a batch') }, { done: o.steps.students, href: '/app/students/new', label: t('শিক্ষার্থী যোগ করুন বা এক্সেল থেকে আনুন', 'Add students or import from Excel') },
          { done: o.steps.payment, href: '/app/dues', label: t('একটি ফি জমা নিন', 'Record one fee') }, { done: o.steps.invite, href: '/app/staff', label: t('একজন শিক্ষককে আমন্ত্রণ জানান', 'Invite a teacher') },
        ] : [];
        return (
          <>
            {canWrite && <div className="lg:hidden"><Quick teacher={teacher} /></div>}
            <div className={cn('grid gap-3 lg:gap-4', o && 'grid-cols-2 xl:grid-cols-4')}>
              {o && <Stat href="/app/dues" icon={HandCoins} tint="bg-due-soft text-due" tone="text-due" value={taka(o.duePaisa)} label={t('মোট বাকি', 'Total due')} note={t(`${n(o.studentsDue)} জন শিক্ষার্থী`, `${o.studentsDue} students`)} />}
              {o && <Stat href="/app/cash" icon={Banknote} tint="bg-paid-soft text-paid" tone="text-paid" value={taka(o.collectedPaisa)} label={t('জমা হয়েছে', 'Collected')} note={month(h.month)} />}
              <Stat href="/app/attendance" icon={UserX} tint="bg-warn-bg text-warn" value={n(h.absentToday)} label={t('আজ অনুপস্থিত', 'Absent today')} note={t(`${n(h.batches)}টির মধ্যে ${n(h.attendanceDone)}টি ব্যাচের হাজিরা হয়েছে`, `${h.attendanceDone} of ${h.batches} batches marked`)} />
              {o && <Stat href="/app/students" icon={UserPlus} tint="bg-primary-soft text-primary" value={n(o.newStudents)} label={t('এ মাসে নতুন', 'New this month')} note={t(`মোট ${n(o.activeStudents)} জন`, `${o.activeStudents} in total`)} />}
            </div>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              {o && o.trend.some((m) => m.collectedPaisa > 0) && <CollectionChart data={o.trend} />}
              <TodayClasses />
              {steps.some((s) => !s.done) && (
                <Card className="space-y-2"><h2 className="text-lg font-semibold">{t('শুরু করার ধাপ', 'First steps')}</h2>
                  <ol>{steps.map((s) => <li key={s.href}><Link href={s.href} className={cn('flex min-h-11 items-center gap-3', s.done && 'text-muted-foreground line-through')}><span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full border border-input', s.done && 'border-paid bg-paid text-white')}>{s.done && <Check className="size-4" />}</span>{s.label}</Link></li>)}</ol>
                  {(o!.hasSample || !o!.steps.students) && <SampleButton loaded={o!.hasSample} />}
                </Card>
              )}
            </div>
          </>
        );
      }}</Load>
    </Page>
  );
}
