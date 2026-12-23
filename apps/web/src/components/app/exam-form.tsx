'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { dhakaDate } from '@batchkhata/shared/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAction, useBatches } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { Busy, Field, Select } from './bits';

export function ExamForm({ e, close }: { e?: { id: string; name: string; date: string; fullMarks: number }; close: () => void }) {
  const { t } = useI18n();
  const router = useRouter();
  const batches = useBatches();
  const [f, set] = useState({ batchId: '', name: e?.name ?? '', date: e?.date ?? dhakaDate(new Date()), full: String(e?.fullMarks ?? 100) });
  const m = useAction(async () => { const body = { name: f.name, date: f.date, fullMarks: Number(f.full) }; if (e) { await api.put(`/exams/${e.id}`, body); return e; } return api.post<{ id: string }>('/exams', { ...body, batchId: f.batchId }); }, { done: t('সেভ হয়েছে', 'Saved'), onDone: (r) => { close(); if (!e) router.push(`/app/exams/${r.id}`); } });
  return (
    <Dialog open onOpenChange={(o) => !o && close()}><DialogContent aria-describedby={undefined}><DialogHeader><DialogTitle>{e ? t('পরীক্ষা বদলান', 'Edit exam') : t('নতুন পরীক্ষা', 'New exam')}</DialogTitle></DialogHeader>
      <form className="space-y-4" onSubmit={(x) => { x.preventDefault(); m.mutate(); }}>
        {!e && <Field label={t('ব্যাচ', 'Batch')}><Select name="batch" required value={f.batchId} onChange={(x) => set({ ...f, batchId: x.target.value })}><option value="">{t('ব্যাচ বাছুন', 'Choose a batch')}</option>{batches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>}
        <Field label={t('পরীক্ষার নাম', 'Exam name')}><Input name="name" required maxLength={60} value={f.name} onChange={(x) => set({ ...f, name: x.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label={t('তারিখ', 'Date')}><Input type="date" required value={f.date} onChange={(x) => set({ ...f, date: x.target.value })} /></Field><Field label={t('পূর্ণমান', 'Full marks')}><Input name="full" type="number" inputMode="numeric" min={1} max={1000} required value={f.full} onChange={(x) => set({ ...f, full: x.target.value })} /></Field></div>
        <Busy busy={m.isPending} size="lg" className="w-full">{t('সেভ করুন', 'Save')}</Busy>
      </form></DialogContent></Dialog>
  );
}
