'use client';
import { Phone } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { dhakaDate, parseTaka } from '@batchkhata/shared/client';
import { Avatar, Busy, Card, Confirm, DueStatus, Empty, Field, Load, Menu, methodName, MoneyInput, Page, Section, Select, studentName, takaText } from '@/components/app/bits';
import { useCentre } from '@/components/app/shell';
import { EnrolFields, enrolBody, newEnrol, StudentForm } from '@/components/app/student-form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAction, useApi, useBatches } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Due, Student } from '@/lib/types';
import { cn } from '@/lib/utils';

type Enrolment = Student['enrolments'][number];
type Open = null | { kind: 'edit' | 'enrol' | 'left' | 'erase' } | { kind: 'move' | 'leave' | 'discount'; e: Enrolment } | { kind: 'adjust' | 'writeoff' | 'undo'; d: Due };

function Form({ title, onClose, busy, action, onSubmit, children }: { title: string; onClose: () => void; busy: boolean; action: string; onSubmit: () => void; children: ReactNode }) {
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="max-h-[90dvh] overflow-y-auto" aria-describedby={undefined}><DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader><form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }}>{children}<Busy busy={busy} size="lg" className="w-full">{action}</Busy></form></DialogContent></Dialog>;
}
function Dialogs({ s, open, close }: { s: Student; open: NonNullable<Open>; close: () => void }) {
  const i = useI18n();
  const { t, month, taka } = i;
  const router = useRouter();
  const batches = useBatches();
  const now = dhakaDate(new Date());
  const e = 'e' in open ? open.e : null, d = 'd' in open ? open.d : null;
  const [enrol, setEnrol] = useState(newEnrol());
  const [v, set] = useState({ batchId: '', date: now, billFrom: 'NEXT_MONTH', amount: e ? takaText(e.discountPaisa ?? 0) : d ? takaText(d.amountPaisa) : '', reason: e && open.kind === 'discount' ? e.discountReason ?? '' : '' });
  const paisa = parseTaka(v.amount || '0');
  const m = useAction((fn: () => Promise<unknown>) => fn(), { done: t('সেভ হয়েছে', 'Saved'), onDone: () => { close(); if (open.kind === 'erase') router.replace('/app/students'); } });
  const reason = <Field label={t('কারণ', 'Reason')}><Input required={open.kind !== 'discount' || !!paisa} maxLength={200} value={v.reason} onChange={(x) => set({ ...v, reason: x.target.value })} /></Field>;
  const date = <Field label={t('তারিখ', 'Date')}><Input type="date" required max={now} min={e?.startDate} value={v.date} onChange={(x) => set({ ...v, date: x.target.value })} /></Field>;
  const f = { onClose: close, busy: m.isPending };
  switch (open.kind) {
    case 'edit': return <Dialog open onOpenChange={(o) => !o && close()}><DialogContent className="max-h-[90dvh] overflow-y-auto" aria-describedby={undefined}><DialogHeader><DialogTitle>{t('তথ্য বদলান', 'Edit details')}</DialogTitle></DialogHeader><StudentForm s={s} busy={m.isPending} action={t('সেভ করুন', 'Save')} onSave={(b) => m.mutate(() => api.put(`/students/${s.id}`, b))} /></DialogContent></Dialog>;
    case 'enrol': return <Form {...f} title={t('ব্যাচে যোগ করুন', 'Add to a batch')} action={t('যোগ করুন', 'Add')} onSubmit={() => m.mutate(() => api.post(`/students/${s.id}/enrolments`, enrolBody(enrol)))}><EnrolFields value={enrol} onChange={setEnrol} skip={s.enrolments.filter((x) => !x.endDate).map((x) => x.batchId)} /></Form>;
    case 'left': return <Confirm open onClose={close} title={t('শিক্ষার্থী চলে গেছে?', 'Has this student left?')} action={t('চলে গেছে', 'Mark as left')} busy={m.isPending} onConfirm={() => m.mutate(() => api.post(`/students/${s.id}/leave`))}><p>{t('পুরোনো হিসাব থাকবে। আবার ব্যাচে যোগ করলে চালু হবে।', 'Old records stay. Adding the student to a batch makes them active again.')}</p></Confirm>;
    case 'erase': return <Confirm open onClose={close} danger title={t('ব্যক্তিগত তথ্য মুছবেন?', 'Delete personal data?')} action={t('মুছুন', 'Delete')} busy={m.isPending} onConfirm={() => m.mutate(() => api.del(`/students/${s.id}`))}><p>{t('নাম, ফোন, স্কুল, হাজিরা, নম্বর ও এসএমএস চিরতরে মুছে যাবে। টাকার হিসাবে শুধু শিক্ষার্থী নম্বর থাকবে। এটি ফেরানো যাবে না।', 'Name, phone, school, attendance, marks and SMS are deleted for good. Money records keep only the student number. This cannot be undone.')}</p></Confirm>;
    case 'move': return <Form {...f} title={t(`${e!.batch} থেকে বদলান`, `Move from ${e!.batch}`)} action={t('ব্যাচ বদলান', 'Change batch')} onSubmit={() => m.mutate(() => api.post(`/enrolments/${e!.id}/move`, { batchId: v.batchId, date: v.date, billFrom: v.billFrom }))}>
      <Field label={t('নতুন ব্যাচ', 'New batch')}><Select required value={v.batchId} onChange={(x) => set({ ...v, batchId: x.target.value })}><option value="">{t('ব্যাচ বাছুন', 'Choose a batch')}</option>{batches.data?.filter((b) => !s.enrolments.some((x) => !x.endDate && x.batchId === b.id)).map((b) => <option key={b.id} value={b.id}>{b.name} ({taka(b.feePaisa ?? 0)})</option>)}</Select></Field>{date}
      <Field label={t('নতুন ব্যাচের বেতন শুরু', 'Charge the new batch from')}><Select value={v.billFrom} onChange={(x) => set({ ...v, billFrom: x.target.value })}><option value="NEXT_MONTH">{t('পরের মাস থেকে', 'Next month')}</option><option value="THIS_MONTH">{t('এই মাস থেকেই', 'This month')}</option></Select></Field>{v.date.slice(0, 7) < now.slice(0, 7) && <p className="text-sm text-muted-foreground">{t(`${month(v.date.slice(0, 7))}-এর পরের মাসগুলোতে আগের ব্যাচের বেতন ০ হবে। জমা টাকা নতুন ব্যাচে যাবে।`, `Old batch fees after ${month(v.date.slice(0, 7))} become 0. Money already paid moves to the new batch.`)}</p>}</Form>;
    case 'leave': return <Form {...f} title={t(`${e!.batch} ছেড়ে দিচ্ছে`, `Leaving ${e!.batch}`)} action={t('ব্যাচ ছাড়ান', 'Leave batch')} onSubmit={() => m.mutate(() => api.post(`/enrolments/${e!.id}/leave`, { endDate: v.date, reason: v.reason || null }))}><p>{t('নতুন বেতন আর যোগ হবে না। আগের বকেয়া থাকবে।', 'No new dues are added. Old dues stay.')}</p>{date}<Field label={t('কারণ (ইচ্ছা হলে)', 'Reason (optional)')}><Input maxLength={200} value={v.reason} onChange={(x) => set({ ...v, reason: x.target.value })} /></Field></Form>;
    case 'discount': return <Form {...f} title={t('মাসিক ছাড়', 'Monthly discount')} action={t('সেভ করুন', 'Save')} onSubmit={() => m.mutate(() => api.put(`/enrolments/${e!.id}/discount`, { discountPaisa: paisa ?? -1, discountReason: v.reason || null }))}><p>{t('পরের মাস থেকে কার্যকর। এই মাসের জন্য নিচের তালিকা থেকে মাসটি বদলান।', 'Applies to new months. For this month, change the month itself in the fee list.')}</p><Field label={t('ছাড়', 'Discount')}><MoneyInput value={v.amount} onChange={(amount) => set({ ...v, amount })} /></Field>{reason}</Form>;
    case 'adjust': return <Form {...f} title={`${month(d!.month)}, ${d!.batch}`} action={t('সেভ করুন', 'Save')} onSubmit={() => m.mutate(() => api.post(`/fees/dues/${d!.id}/adjust`, { amountPaisa: paisa ?? -1, reason: v.reason }))}><Field label={t('এই মাসের বেতন', 'Fee for this month')} hint={t('আগে বেশি জমা থাকলে বাকিটা অগ্রিম হবে', 'If more was already paid, the rest becomes advance')}><MoneyInput value={v.amount} onChange={(amount) => set({ ...v, amount })} /></Field>{reason}</Form>;
    case 'writeoff': return <Form {...f} title={t(`${taka(d!.duePaisa)} মওকুফ করবেন?`, `Write off ${taka(d!.duePaisa)}?`)} action={t('মওকুফ করুন', 'Write off')} onSubmit={() => m.mutate(() => api.post(`/fees/dues/${d!.id}/write-off`, { reason: v.reason }))}><p>{month(d!.month)}, {d!.batch}</p>{reason}</Form>;
    case 'undo': return <Form {...f} title={t('মওকুফ ফিরিয়ে নেবেন?', 'Undo the write-off?')} action={t('আবার বাকি করুন', 'Make it due again')} onSubmit={() => m.mutate(() => api.post(`/fees/dues/${d!.id}/undo-write-off`, { reason: v.reason }))}>{reason}</Form>;
  }
}
function View({ s }: { s: Student }) {
  const i = useI18n();
  const { t, n, taka, month, date } = i;
  const { owner, teacher, canWrite } = useCentre();
  const [open, setOpen] = useState<Open>(null);
  const office = !teacher, live = canWrite && s.status !== 'DELETED';
  const meta = <>#{n(s.no)}{s.className && ` · ${s.className}`}{s.school && ` · ${s.school}`}{s.isSample && ` · ${t('নমুনা', 'Sample')}`}{s.status === 'LEFT' && ` · ${t('চলে গেছে', 'Left')}`}</>;
  const came = s.attendance.total ? Math.floor(((s.attendance.total - s.attendance.absent) / s.attendance.total) * 100) : 0;
  return (
    <Page wide title={<span className="flex items-center gap-3"><Avatar name={studentName(s, i)} className="size-11 text-lg" />{studentName(s, i)}</span>} sub={meta} back="/app/students" action={<Menu items={[office && live && { label: t('তথ্য বদলান', 'Edit details'), onSelect: () => setOpen({ kind: 'edit' }) }, office && live && { label: t('আরেক ব্যাচে যোগ করুন', 'Add to a batch'), onSelect: () => setOpen({ kind: 'enrol' }) }, office && live && s.status === 'ACTIVE' && !s.enrolments.some((e) => !e.endDate) && { label: t('চলে গেছে', 'Mark as left'), onSelect: () => setOpen({ kind: 'left' }) }, owner && live && { label: t('ব্যক্তিগত তথ্য মুছুন', 'Delete personal data'), danger: true, onSelect: () => setOpen({ kind: 'erase' }) }]} />}>
      <div className={cn('grid items-start gap-4', office && 'lg:grid-cols-[3fr_2fr]')}>
      {office && <div className="min-w-0 space-y-4">
              <Card className="space-y-3 lg:p-5"><div className="flex items-end justify-between gap-3"><div><p className="text-muted-foreground">{s.duePaisa ? t('মোট বাকি', 'Total due') : s.advancePaisa ? t('অগ্রিম', 'Advance') : t('কোনো বাকি নেই', 'Nothing due')}</p><p className={cn('tnum text-3xl font-bold', s.duePaisa ? 'text-due' : 'text-paid')}>{taka(s.duePaisa || s.advancePaisa || 0)}</p></div>{canWrite && s.status !== 'DELETED' && <Button asChild size="lg"><Link href={`/app/pay?student=${s.id}`}>{t('ফি জমা নিন', 'Collect fee')}</Link></Button>}</div>
          {s.guardianPhone && <a href={`tel:${s.guardianPhone}`} className="flex min-h-11 items-center gap-2 text-primary"><Phone className="size-4" />{s.guardianName ?? t('অভিভাবক', 'Guardian')}, <span className="tnum">{n(s.guardianPhone)}</span></a>}</Card>
      {!!s.dues?.length && <Section title={t('মাসের বেতন', 'Monthly fees')}><ul className="khata">{[...s.dues].reverse().map((d) => <li key={d.id} className="flex min-h-14 items-center pl-4"><span className="min-w-0 flex-1 py-2"><span className="block font-medium">{d.kind === 'OPENING' ? t('আগের বকেয়া', 'Old due') : month(d.month)}</span><span className="block truncate text-sm text-muted-foreground">{d.batch}</span></span><span className="tnum pr-2 text-right"><span className="block font-semibold">{taka(d.amountPaisa)}</span><DueStatus status={d.status} />{d.status === 'PARTIAL' && <span className="ml-1 text-sm text-due">{taka(d.duePaisa)}</span>}</span><span className="w-11">{owner && canWrite && <Menu items={[!d.writtenOffPaisa && { label: t('এই মাসের বেতন বদলান', 'Change this month’s fee'), onSelect: () => setOpen({ kind: 'adjust', d }) }, d.duePaisa > 0 && { label: t('মওকুফ করুন', 'Write off'), danger: true, onSelect: () => setOpen({ kind: 'writeoff', d }) }, d.writtenOffPaisa > 0 && { label: t('মওকুফ ফিরিয়ে নিন', 'Undo write-off'), onSelect: () => setOpen({ kind: 'undo', d }) }]} />}</span></li>)}</ul></Section>}
      {!!s.payments?.length && <Section title={t('জমার রসিদ', 'Payments')}><ul className="khata">{s.payments.map((p) => <li key={p.id}><Link href={`/app/receipt?id=${p.id}`} className="flex min-h-14 items-center gap-3 pr-3 hover:bg-muted/60"><span className="tnum w-11 shrink-0 text-center text-sm text-muted-foreground">{n(p.receiptNo)}</span><span className="min-w-0 flex-1 text-sm text-muted-foreground">{i.time(p.createdAt)}<span className="block">{methodName(i, p.method)}, {p.collectedBy}</span></span><span className={cn('tnum font-bold', p.reversed && 'text-muted-foreground line-through', p.kind === 'REVERSAL' && 'text-due')}>{taka(p.amountPaisa)}</span></Link></li>)}</ul></Section>}
      </div>}
      <div className="min-w-0 space-y-4">
      <Section title={t('ব্যাচ', 'Batches')}>{!s.enrolments.length ? <Empty action={office && live && <Button onClick={() => setOpen({ kind: 'enrol' })}>{t('ব্যাচে যোগ করুন', 'Add to a batch')}</Button>}>{t('কোনো ব্যাচে নেই।', 'Not in any batch.')}</Empty> : (
        <ul className="khata">{s.enrolments.map((e) => <li key={e.id} className="flex min-h-14 items-center gap-2 pl-4"><span className={cn('min-w-0 flex-1 py-2', e.endDate && 'text-muted-foreground')}><span className="block font-medium">{e.batch}</span><span className="tnum block text-sm text-muted-foreground">{date(e.startDate)}{e.endDate && ` – ${date(e.endDate)}`}{e.feePaisa !== undefined && !e.endDate && ` · ${taka(e.feePaisa)}`}{!!e.discountPaisa && ` · ${t('ছাড়', 'discount')} ${taka(e.discountPaisa)} (${e.discountReason})`}</span></span>{office && live && !e.endDate && <Menu items={[{ label: t('ব্যাচ বদলান', 'Change batch'), onSelect: () => setOpen({ kind: 'move', e }) }, owner && { label: t('ছাড় দিন', 'Set discount'), onSelect: () => setOpen({ kind: 'discount', e }) }, { label: t('ব্যাচ ছাড়ান', 'Leave batch'), danger: true, onSelect: () => setOpen({ kind: 'leave', e }) }]} />}</li>)}</ul>
      )}</Section>
      <Section title={t('হাজিরা', 'Attendance')}><Card>{!s.attendance.total ? <p className="text-muted-foreground">{t('এখনও হাজিরা নেওয়া হয়নি।', 'No attendance yet.')}</p> : <><div className="flex items-center gap-3"><b className="tnum text-2xl">{n(came)}%</b><div aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-due-soft"><div className="h-full rounded-full bg-paid" style={{ width: `${came}%` }} /></div></div><p className="mt-1">{t(`${n(s.attendance.total)} ক্লাসে ${n(s.attendance.absent)} দিন অনুপস্থিত`, `Absent ${s.attendance.absent} of ${s.attendance.total} classes`)}</p>{s.attendance.recentAbsences.length > 0 && <p className="mt-1 text-sm text-muted-foreground">{s.attendance.recentAbsences.map((a) => date(a.date)).join(', ')}</p>}</>}</Card></Section>
      {s.results.length > 0 && <Section title={t('পরীক্ষার ফল', 'Results')}><ul className="khata">{s.results.map((r) => <li key={r.examId}><Link href={`/app/exams/${r.examId}`} className="flex min-h-14 items-center justify-between gap-3 px-4 hover:bg-muted/60"><span><span className="block font-medium">{r.exam}</span><span className="block text-sm text-muted-foreground">{date(r.date)}</span></span><span className="tnum font-bold">{r.marks === null ? t('অনুপস্থিত', 'Absent') : `${n(r.marks)}/${n(r.fullMarks)}`}</span></Link></li>)}</ul></Section>}
      {owner && <p><Link className="inline-flex min-h-11 items-center font-medium text-primary hover:underline" href={`/app/history?student=${s.id}`}>{t('পরিবর্তনের ইতিহাস', 'Change history')}</Link></p>}
      </div></div>
      {open && <Dialogs s={s} open={open} close={() => setOpen(null)} />}
    </Page>
  );
}
export default function StudentPage() {
  const { t } = useI18n();
  const q = useApi<Student>(`/students/${useParams<{ id: string }>().id}`);
  return q.data ? <View s={q.data} /> : <Page title={t('শিক্ষার্থী', 'Student')} back="/app/students"><Load q={q}>{() => null}</Load></Page>;
}
