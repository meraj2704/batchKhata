'use client';
import Link from 'next/link';
import { useState } from 'react';
import { DAY_MS, dhakaMonth, toEnDigits } from '@batchkhata/shared/client';
import { Avatar, DueStatus, Empty, Load, Menu, MonthSelect, Page, Select, studentName } from '@/components/app/bits';
import { useCentre } from '@/components/app/shell';
import { SmsSend } from '@/components/app/sms-send';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { api } from '@/lib/api';
import { useAction, useApi, useBatches } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { DuesList } from '@/lib/types';

export default function Dues() {
  const i = useI18n();
  const { t, n, taka, month } = i;
  const { owner, canWrite } = useCentre();
  const [f, setF] = useState({ month: '', batchId: '', show: 'unpaid' });
  const [find, setFind] = useState('');
  const [off, setOff] = useState<Set<string>>(new Set());
  const batches = useBatches();
  const q = useApi<DuesList>(`/fees/dues?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`);
  const generate = useAction(() => api.post<{ created: number }>('/fees/dues/generate', { month: f.month || dhakaMonth(new Date()) }), { });
  const reminded = (at: string) => { const days = Math.floor((Date.now() - Date.parse(at)) / DAY_MS); return days < 1 ? t('আজ মনে করানো হয়েছে', 'reminded today') : t(`${n(days)} দিন আগে মনে করানো`, `reminded ${days}d ago`); };
  const filter = (x: Partial<typeof f>) => { setF({ ...f, ...x }); setOff(new Set()); };
  return (
    <Page wide title={t('বকেয়ার খাতা', 'Dues')} action={<Menu items={[owner && canWrite && { label: t(`${month(f.month || dhakaMonth(new Date()))}-এর বেতন তৈরি করুন`, `Create dues for ${month(f.month || dhakaMonth(new Date()))}`), onSelect: () => generate.mutate() }]} />}>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <Input type="search" className="max-lg:col-start-1 max-lg:row-start-1" aria-label={t('খুঁজুন', 'Search')} placeholder={t('নাম, নম্বর বা ফোন', 'Name, number or phone')} value={find} onChange={(e) => setFind(e.target.value)} />
        <MonthSelect all value={f.month} onChange={(m) => filter({ month: m })} />
        <Select aria-label={t('ব্যাচ', 'Batch')} value={f.batchId} onChange={(e) => filter({ batchId: e.target.value })}><option value="">{t('সব ব্যাচ', 'All batches')}</option>{batches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
        <Select aria-label={t('অবস্থা', 'Status')} className="max-lg:order-first max-lg:col-start-2 max-lg:row-start-1" value={f.show} onChange={(e) => filter({ show: e.target.value })}><option value="unpaid">{t('শুধু বাকি', 'Unpaid only')}</option><option value="all">{t('সবাই', 'Everyone')}</option></Select>
      </div>
      <Load q={q}>{(d) => {
        const due = d.students.filter((s) => s.duePaisa > 0);
        const words = toEnDigits(find.trim().toLowerCase());
        const list = words ? d.students.filter((s) => studentName(s, i).toLowerCase().includes(find.trim().toLowerCase()) || String(s.no) === words || (/^\d{3,}$/.test(words) && s.guardianPhone?.includes(words))) : d.students;
        // Reminders go only to people who can be seen in the list.
        const pick = list.filter((s) => s.duePaisa > 0).filter((s) => s.canSms && !off.has(s.id));
        return (
          <div className="grid items-start gap-4 lg:grid-cols-[1fr_18rem]">
            <div className="flex flex-wrap items-end justify-between gap-3 lg:sticky lg:top-22 lg:order-2 lg:flex-col lg:items-stretch lg:surface lg:p-5">
              <div><p className="text-muted-foreground">{t(`${n(due.length)} জনের কাছে বাকি`, `${due.length} students owe`)}</p><p className="tnum text-4xl leading-tight font-bold text-due">{taka(d.totals.duePaisa)}</p><p className="tnum text-sm text-muted-foreground">{t(`ধার্য ${taka(d.totals.amountPaisa)}, আদায় ${taka(d.totals.paidPaisa)}`, `Billed ${taka(d.totals.amountPaisa)}, paid ${taka(d.totals.paidPaisa)}`)}</p>{d.totals.amountPaisa > 0 && <div aria-hidden className="mt-3 h-2 overflow-hidden rounded-full bg-due-soft max-lg:hidden"><div className="h-full rounded-full bg-paid" style={{ width: `${(d.totals.paidPaisa / d.totals.amountPaisa) * 100}%` }} /></div>}</div>
              {canWrite && pick.length > 0 && <SmsSend path="/sms/reminders" body={() => ({ studentIds: pick.map((s) => s.id) })} label={t(`${n(pick.length)} জনকে মনে করান`, `Remind ${pick.length}`)} />}
            </div>
            {!list.length ? <Empty>{d.students.length ? t('এই নামে কেউ নেই।', 'Nobody matches this search.') : t('এখানে কোনো বকেয়া নেই।', 'Nothing is due here.')}</Empty> : (
              <ul className="khata" data-testid="dues-list">{list.map((s) => (
                <li key={s.id} className="flex min-h-16 items-center">
                  <span className="flex w-11 shrink-0 items-center justify-center">{canWrite && s.duePaisa > 0 && s.canSms ? <label className="flex size-11 items-center justify-center"><Checkbox className="size-5" aria-label={t(`${studentName(s, i)} বাছুন`, `Select ${studentName(s, i)}`)} checked={!off.has(s.id)} onCheckedChange={(v) => setOff((o) => { const x = new Set(o); if (v) x.delete(s.id); else x.add(s.id); return x; })} /></label> : <span className="tnum text-sm text-muted-foreground">{n(s.no)}</span>}</span>
                  <Link href={`/app/students/${s.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-2 pl-1"><Avatar name={studentName(s, i)} className="max-sm:hidden" /><span className="min-w-0 flex-1 2xl:flex 2xl:items-center 2xl:gap-4"><span className="block truncate font-semibold 2xl:w-1/3">{studentName(s, i)}</span><span className="block truncate text-sm text-muted-foreground 2xl:flex-1">{s.dues.length > 2 ? t(`${n(s.dues.length)} মাস: ${month(s.dues[0]!.month)} থেকে`, `${s.dues.length} months, from ${month(s.dues[0]!.month)}`) : s.dues.map((x) => (x.kind === 'OPENING' ? t('আগের বকেয়া', 'Old due') : month(x.month))).join(', ')}{s.left && ` · ${t('চলে গেছে', 'left')}`}<span className="2xl:hidden">{s.lastReminderAt && ` · ${reminded(s.lastReminderAt)}`}</span></span><span className="hidden w-44 shrink-0 text-sm text-muted-foreground 2xl:block">{s.lastReminderAt && reminded(s.lastReminderAt)}</span></span></Link>
                  {s.duePaisa > 0 ? <><span className="tnum px-2 text-right font-bold text-due xl:w-28">{taka(s.duePaisa)}</span>{canWrite && <Button asChild size="sm" variant="outline" className="mr-2 h-11"><Link href={`/app/pay?student=${s.id}`}>{t('জমা', 'Collect')}</Link></Button>}</> : <span className="px-3"><DueStatus status={s.dues.some((x) => x.status === 'WRITTEN_OFF') ? 'WRITTEN_OFF' : 'PAID'} /></span>}
                </li>
              ))}</ul>
            )}
          </div>
        );
      }}</Load>
    </Page>
  );
}
