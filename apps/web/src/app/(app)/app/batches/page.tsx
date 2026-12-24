'use client';
import { Clock, Layers, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { DAY_LABEL, DAYS, parseTaka, type Day } from '@batchkhata/shared/client';
import { Busy, Card, Confirm, Empty, Field, Load, Menu, MoneyInput, Page, Select, takaText } from '@/components/app/bits';
import { useCentre } from '@/components/app/shell';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAction, useApi, useBatches } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Batch, Member } from '@/lib/types';
import { cn } from '@/lib/utils';

function BatchForm({ b, close }: { b?: Batch; close: () => void }) {
  const { t, lang } = useI18n();
  const members = useApi<Member[]>('/centre/members');
  const [f, set] = useState({ name: b?.name ?? '', subject: b?.subject ?? '', teacherId: b?.teacherId ?? '', days: b?.days ?? ([] as Day[]), startTime: b?.startTime ?? '', endTime: b?.endTime ?? '', fee: b ? takaText(b.feePaisa ?? 0) : '' });
  const paisa = parseTaka(f.fee);
  const m = useAction(() => { const body = { name: f.name, subject: f.subject, teacherId: f.teacherId || null, days: f.days, startTime: f.startTime || null, endTime: f.endTime || null, feePaisa: paisa ?? -1 }; return b ? api.put(`/batches/${b.id}`, body) : api.post(`/batches`, body); }, { done: t('ব্যাচ সেভ হয়েছে', 'Batch saved'), onDone: close });
  return (
    <Dialog open onOpenChange={(o) => !o && close()}><DialogContent className="max-h-[90dvh] overflow-y-auto" aria-describedby={undefined}><DialogHeader><DialogTitle>{b ? t('ব্যাচ বদলান', 'Edit batch') : t('নতুন ব্যাচ', 'New batch')}</DialogTitle></DialogHeader>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <Field label={t('ব্যাচের নাম', 'Batch name')}><Input name="name" required maxLength={80} value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /></Field>
        <Field label={t('বিষয়', 'Subject')}><Input name="subject" required maxLength={80} value={f.subject} onChange={(e) => set({ ...f, subject: e.target.value })} /></Field>
        <Field label={t('মাসিক বেতন', 'Monthly fee')} hint={b && t('নতুন বেতন পরের মাস থেকে কার্যকর', 'A new fee applies to future months only')} error={f.fee && paisa === null ? t('সঠিক টাকার অঙ্ক লিখুন', 'Enter a valid amount') : undefined}><MoneyInput name="fee" required value={f.fee} onChange={(fee) => set({ ...f, fee })} /></Field>
        <Field label={t('শিক্ষক', 'Teacher')}><Select value={f.teacherId} onChange={(e) => set({ ...f, teacherId: e.target.value })}><option value="">{t('ঠিক করা হয়নি', 'Not set')}</option>{members.data?.filter((x) => x.active || x.id === f.teacherId).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
        <fieldset><legend className="mb-1.5 text-sm font-medium">{t('ক্লাসের দিন', 'Class days')}</legend><div className="grid grid-cols-7 gap-1">{DAYS.map((d) => <button type="button" key={d} aria-pressed={f.days.includes(d)} onClick={() => set({ ...f, days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d] })} className={cn('min-h-11 rounded-md border border-input text-sm', f.days.includes(d) && 'border-primary bg-primary text-primary-foreground')}>{DAY_LABEL[d][lang === 'bn' ? 0 : 1]}</button>)}</div></fieldset>
        <div className="grid grid-cols-2 gap-3"><Field label={t('শুরু', 'Starts')}><Input type="time" value={f.startTime} onChange={(e) => set({ ...f, startTime: e.target.value })} /></Field><Field label={t('শেষ', 'Ends')}><Input type="time" value={f.endTime} onChange={(e) => set({ ...f, endTime: e.target.value })} /></Field></div>
        <Busy busy={m.isPending} size="lg" className="w-full">{t('সেভ করুন', 'Save')}</Busy>
      </form></DialogContent></Dialog>
  );
}
export default function Batches() {
  const { t, n, taka, lang } = useI18n();
  const { owner, canWrite, teacher } = useCentre();
  const q = useBatches();
  const router = useRouter();
  const asked = !!useSearchParams().get('new') && owner && canWrite; // the New button in the header
  const [picked, setEdit] = useState<Batch | 'new' | null>(null);
  const edit = picked ?? (asked ? 'new' : null);
  const close = () => { setEdit(null); if (asked) router.replace('/app/batches', { scroll: false }); };
  const [gone, setGone] = useState<Batch | null>(null);
  const archive = useAction(() => api.del(`/batches/${gone!.id}`), { done: t('ব্যাচ বন্ধ হয়েছে', 'Batch closed'), onDone: () => setGone(null) });
  const clock = (x: string) => { const [h, m] = x.split(':'); return n(`${Number(h) % 12 || 12}:${m}`); };
  return (
    <Page wide title={t('ব্যাচ', 'Batches')} action={owner && canWrite && <Button onClick={() => setEdit('new')}><Plus />{t('যোগ', 'Add')}</Button>}>
      <Load q={q} empty={<Empty action={owner && <Button onClick={() => setEdit('new')}>{t('প্রথম ব্যাচ যোগ করুন', 'Add the first batch')}</Button>}>{teacher ? t('আপনার নামে এখনও কোনো ব্যাচ নেই। মালিককে বলুন।', 'No batch is set for you yet. Ask the owner.') : t('এখনও কোনো ব্যাচ নেই।', 'No batches yet.')}</Empty>}>{(rows) => (
        <div className="grid gap-3 lg:grid-cols-2 lg:gap-4 xl:grid-cols-3">{rows.map((b) => (
          <Card key={b.id} className="flex flex-col gap-3 lg:p-5">
            <div className="flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-lg brand-gradient text-white"><Layers className="size-5" /></span><div className="min-w-0 flex-1"><p className="text-lg leading-snug font-semibold break-words">{b.name}</p><p className="text-sm text-muted-foreground">{b.subject}{b.teacher && `, ${b.teacher}`}</p>{b.startTime && <span className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground"><Clock className="size-3.5" />{clock(b.startTime)}{b.endTime && `–${clock(b.endTime)}`}</span>}</div>{owner && canWrite && <span className="-mt-2 -mr-3"><Menu items={[{ label: t('বদলান', 'Edit'), onSelect: () => setEdit(b) }, { label: t('ব্যাচ বন্ধ করুন', 'Close batch'), danger: true, onSelect: () => setGone(b) }]} /></span>}</div>
            <div className="flex flex-wrap items-center gap-1">{DAYS.map((d) => <span key={d} className={cn('rounded-md px-1.5 py-0.5 text-xs font-medium', b.days.includes(d) ? 'bg-primary-soft text-primary' : 'text-muted-foreground/70')}>{DAY_LABEL[d][lang === 'bn' ? 0 : 1]}</span>)}</div>
            <div className="mt-auto flex items-center justify-between gap-3 border-t pt-3"><p className="text-sm text-muted-foreground"><b className="tnum text-base text-foreground">{n(b.students)}</b> {t('জন', 'students')}{b.feePaisa !== undefined && <>, <b className="tnum text-base text-foreground">{taka(b.feePaisa)}</b>/{t('মাস', 'month')}</>}</p><Link className="inline-flex min-h-9 items-center text-sm font-semibold text-primary hover:underline" href={`/app/attendance/report?batch=${b.id}`}>{t('হাজিরার হিসাব', 'Attendance')}</Link></div>
          </Card>
        ))}</div>
      )}</Load>
      {edit && <BatchForm b={edit === 'new' ? undefined : edit} close={close} />}
      <Confirm open={!!gone} onClose={() => setGone(null)} danger title={t('ব্যাচ বন্ধ করবেন?', 'Close this batch?')} action={t('বন্ধ করুন', 'Close')} busy={archive.isPending} onConfirm={() => archive.mutate()}><p>{t('আগে সব শিক্ষার্থীকে ব্যাচ থেকে সরাতে হবে। পুরোনো হিসাব থাকবে।', 'All students must leave the batch first. Old records stay.')}</p></Confirm>
    </Page>
  );
}
