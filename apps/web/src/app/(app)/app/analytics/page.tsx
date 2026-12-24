'use client';
import { CalendarCheck, HandCoins, Percent, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Load, methodName, Page, Select } from '@/components/app/bits';
import { BarList, Columns } from '@/components/panel/charts';
import { Kpi, Panel, PanelLink } from '@/components/panel/panel';
import { DataTable } from '@/components/panel/table';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Insights } from '@/lib/types';

type Batch = Insights['batches'][number];
/** A share from 0 to 100, or null when there is nothing to divide by. Rounded down, so 100% always means all of it. */
const share = (part: number, all: number) => (all > 0 ? Math.floor((part / all) * 100) : null);

export default function Analytics() {
  const i = useI18n();
  const { t, n, taka, month, monthShort } = i;
  const [months, setMonths] = useState('6');
  const q = useApi<Insights>(`/insights?months=${months}`);
  const pct = (v: number | null) => (v === null ? '-' : `${n(v)}%`);
  const rate = (b: { marked: number; absent: number }) => share(b.marked - b.absent, b.marked);
  return (
    <Page wide title={t('বিশ্লেষণ', 'Analytics')} sub={t('ফি, হাজিরা ও শিক্ষার্থী কোন দিকে যাচ্ছে', 'Where fees, attendance and students are heading')} action={<Select aria-label={t('সময়', 'Period')} className="w-44" value={months} onChange={(e) => setMonths(e.target.value)}>{['3', '6', '12'].map((x) => <option key={x} value={x}>{t(`শেষ ${n(x)} মাস`, `Last ${x} months`)}</option>)}</Select>}>
      <Load q={q}>{(d) => {
        const sum = (k: Exclude<keyof Insights['months'][number], 'month'>) => d.months.reduce((a, m) => a + m[k], 0);
        const point = (m: Insights['months'][number], values: number[]) => ({ key: m.month, label: monthShort(m.month), full: month(m.month), values });
        const money = (v: number) => taka(Math.round(v * 100));
        const due = d.ages.reduce((a, x) => a + x.duePaisa, 0);
        return (
          <>
            <div className="grid grid-cols-2 gap-3 lg:gap-4 xl:grid-cols-4">
              <Kpi icon={HandCoins} tint="bg-paid-soft text-paid" label={t('হাতে এসেছে', 'Money received')} value={taka(sum('collectedPaisa'))} note={t(`মাসে গড়ে ${taka(Math.round(sum('collectedPaisa') / d.months.length / 100) * 100)}`, `${taka(Math.round(sum('collectedPaisa') / d.months.length / 100) * 100)} a month`)} />
              <Kpi icon={Percent} label={t('বেতন আদায়ের হার', 'Fees paid')} value={pct(share(sum('paidPaisa'), sum('billedPaisa')))} note={t(`ধার্য ${taka(sum('billedPaisa'))}`, `of ${taka(sum('billedPaisa'))} billed`)} />
              <Kpi icon={CalendarCheck} tint="bg-warn-bg text-warn" label={t('উপস্থিতির হার', 'Attendance')} value={pct(rate({ marked: sum('marked'), absent: sum('absent') }))} note={t(`অনুপস্থিত ${n(sum('absent').toLocaleString('en-IN'))} বার`, `${sum('absent').toLocaleString('en-IN')} absences`)} />
              <Kpi icon={UserPlus} label={t('নতুন শিক্ষার্থী', 'New students')} value={n(sum('joined'))} note={t(`চলে গেছে ${n(sum('left'))}, এখন ${n(d.activeStudents)}`, `${sum('left')} left, ${d.activeStudents} now`)} />
            </div>
            <div className="grid gap-4 lg:gap-5 xl:grid-cols-3">
              <Columns className="xl:col-span-2" title={t('মাসের বেতন কতটা উঠল', 'How much of each month’s fees came in')} sub={t('পুরো বার মানে ওই মাসের ধার্য বেতন, টাকায়', 'The full bar is what was billed for that month, in taka')} series={[t('আদায়', 'Paid'), t('এখনও বাকি', 'Still due')]} format={money} data={d.months.map((m) => point(m, [m.paidPaisa / 100, (m.billedPaisa - m.paidPaisa) / 100]))} />
              <Panel title={t('বকেয়া কত পুরোনো', 'How old the unpaid fees are')} sub={t(`মোট ${taka(due)}`, `${taka(due)} in all`)} action={<PanelLink href="/app/dues">{t('বকেয়া', 'Dues')}</PanelLink>}><BarList format={taka} rows={d.ages.map((a, k) => ({ label: `${[t('এ মাসের', 'This month'), t('গত মাসের', 'Last month'), t('২ মাস আগের', '2 months ago'), t('৩ মাস বা তার আগের', '3 months or older')][k]} · ${t(`${n(a.students)} জন`, `${a.students} students`)}`, value: a.duePaisa }))} /></Panel>
            </div>
            <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
              <Columns title={t('মাসে মাসে অনুপস্থিতি', 'Absences by month')} sub={t('১০০ বার হাজিরা নিলে কতবার অনুপস্থিত', 'Absences for every 100 times attendance was taken')} series={[t('অনুপস্থিত', 'Absent')]} format={(v) => `${n(v)}%`} data={d.months.map((m) => point(m, [m.marked ? Math.round((m.absent / m.marked) * 1000) / 10 : 0]))} />
              <Columns beside title={t('শিক্ষার্থী এল আর গেল', 'Students who joined and left')} sub={t('জন', 'People')} series={[t('নতুন', 'Joined'), t('চলে গেছে', 'Left')]} format={(v) => n(v)} data={d.months.map((m) => point(m, [m.joined, m.left]))} />
              <Panel title={t('কীভাবে টাকা এসেছে', 'How people paid')}><BarList format={taka} rows={d.methods.map((m) => ({ label: methodName(i, m.method), value: m.amountPaisa }))} /></Panel>
              <Panel title={t('কে কত জমা নিয়েছেন', 'Who collected it')} action={<PanelLink href="/app/cash">{t('দৈনিক জমা', 'Daily cash')}</PanelLink>}><BarList format={taka} rows={d.people.map((p) => ({ label: p.name, value: p.amountPaisa }))} /></Panel>
            </div>
            <Panel flush title={t('ব্যাচ ধরে হিসাব', 'Batch by batch')} sub={t('বাকি মানে সব মাস মিলিয়ে এখন পর্যন্ত', 'Due counts every month until now')}>
              <DataTable<Batch> rows={d.batches} empty={t('কোনো ব্যাচ নেই।', 'No batches.')} cols={[
                { label: t('ব্যাচ', 'Batch'), value: (b) => b.name }, { label: t('শিক্ষার্থী', 'Students'), num: true, value: (b) => b.students, cell: (b) => n(b.students) },
                { label: t('ধার্য', 'Billed'), num: true, value: (b) => b.billedPaisa, cell: (b) => taka(b.billedPaisa) }, { label: t('আদায়', 'Paid'), num: true, value: (b) => b.paidPaisa, cell: (b) => taka(b.paidPaisa) },
                { label: t('আদায়ের হার', 'Paid share'), num: true, value: (b) => share(b.paidPaisa, b.billedPaisa), cell: (b) => pct(share(b.paidPaisa, b.billedPaisa)) },
                { label: t('বাকি', 'Due'), num: true, value: (b) => b.duePaisa, cell: (b) => <span className={b.duePaisa ? 'font-semibold text-due' : ''}>{taka(b.duePaisa)}</span> },
                { label: t('উপস্থিতি', 'Attendance'), num: true, value: rate, cell: (b) => pct(rate(b)) },
              ]} />
            </Panel>
          </>
        );
      }}</Load>
    </Page>
  );
}
