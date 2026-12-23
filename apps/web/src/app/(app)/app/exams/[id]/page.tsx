'use client';
import { Printer } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { toEnDigits } from '@batchkhata/shared/client';
import { Busy, Card, Confirm, Load, Menu, Page, studentName } from '@/components/app/bits';
import { ExamForm } from '@/components/app/exam-form';
import { useCentre } from '@/components/app/shell';
import { SmsSend } from '@/components/app/sms-send';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Exam } from '@/lib/types';

const ABSENT = '-';
/** '' = not entered, '-' = absent, otherwise a number up to full marks in steps of 0.25. */
const readMark = (text: string, full: number): number | null | undefined => {
  const s = toEnDigits(text.trim());
  if (s === ABSENT) return null;
  const v = /^\d{1,4}(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
  return v <= full && Number.isInteger(v * 4) ? v : undefined;
};
function Entry({ e, done }: { e: Exam; done: () => void }) {
  const i = useI18n();
  const { t, n } = i;
  const [v, set] = useState<Record<string, string>>(() => Object.fromEntries(e.students.map((s) => [s.id, !s.entered ? '' : s.marks === null ? ABSENT : String(s.marks)])));
  const bad = e.students.filter((s) => v[s.id]!.trim() && readMark(v[s.id]!, e.fullMarks) === undefined);
  const m = useAction(() => api.put(`/exams/${e.id}/marks`, { marks: e.students.filter((s) => v[s.id]!.trim()).map((s) => ({ studentId: s.id, marks: readMark(v[s.id]!, e.fullMarks) })), clear: e.students.filter((s) => s.entered && !v[s.id]!.trim()).map((s) => s.id) }), { done: t('নম্বর সেভ হয়েছে', 'Marks saved'), onDone: done });
  return (
    <form className="space-y-3" onSubmit={(x) => { x.preventDefault(); if (!bad.length) m.mutate(); }}>
      <p className="text-muted-foreground">{t(`পূর্ণমান ${n(e.fullMarks)}। না দিলে "অনুপস্থিত" চাপুন।`, `Out of ${e.fullMarks}. Tap "Absent" if the student did not sit.`)}</p>
      <ul className="khata">{e.students.map((s) => { const wrong = bad.includes(s); return (
        <li key={s.id} className="flex min-h-14 items-center gap-2 pr-2"><span className="tnum w-11 shrink-0 text-center text-sm text-muted-foreground">{n(s.no)}</span><span className="min-w-0 flex-1 truncate pl-1 font-medium">{studentName(s, i)}</span>
          {v[s.id] === ABSENT ? <Button type="button" variant="outline" className="w-44 text-due" onClick={() => set({ ...v, [s.id]: '' })}>{t('অনুপস্থিত', 'Absent')}</Button> : <><Button type="button" variant="ghost" size="sm" className="h-11" onClick={() => set({ ...v, [s.id]: ABSENT })}>{t('অনুপস্থিত', 'Absent')}</Button><Input aria-label={t(`${studentName(s, i)}-এর নম্বর`, `Marks for ${studentName(s, i)}`)} aria-invalid={wrong} inputMode="decimal" enterKeyHint="next" autoComplete="off" className="tnum w-20 text-center text-lg" value={v[s.id]} onChange={(x) => set({ ...v, [s.id]: x.target.value })} /></>}
        </li>); })}</ul>
      {bad.length > 0 && <p role="alert" className="text-due">{t(`${n(bad.length)} জনের নম্বর ঠিক নেই (০ থেকে ${n(e.fullMarks)})`, `${bad.length} marks are not valid (0 to ${e.fullMarks})`)}</p>}
      <Busy busy={m.isPending} disabled={bad.length > 0} size="lg" className="w-full">{t('নম্বর সেভ করুন', 'Save marks')}</Busy>
    </form>
  );
}
function View({ e }: { e: Exam }) {
  const i = useI18n();
  const { t, n, date } = i;
  const { teacher, canWrite } = useCentre();
  const router = useRouter();
  const any = e.students.some((s) => s.entered);
  const [edit, setEdit] = useState(!any && canWrite);
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const del = useAction(() => api.del(`/exams/${e.id}`), { done: t('পরীক্ষা মুছে গেছে', 'Exam deleted'), onDone: () => router.replace('/app/exams') });
  const sorted = [...e.students].sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || a.no - b.no);
  return (
    <Page title={e.name} back="/app/exams" action={canWrite && <Menu items={[{ label: t('পরীক্ষা বদলান', 'Edit exam'), onSelect: () => setDialog('edit') }, !teacher && { label: t('পরীক্ষা মুছুন', 'Delete exam'), danger: true, onSelect: () => setDialog('delete') }]} />}>
      <p className="-mt-3 text-muted-foreground"><span className="hidden font-bold print:inline">{e.centre} · </span>{e.batch}, {date(e.date)}</p>
      {edit ? <Entry e={e} done={() => setEdit(false)} /> : (
        <>
          <Card className="tnum grid grid-cols-3 text-center"><div><p className="text-2xl font-bold">{e.average === null ? '-' : n(e.average)}</p><p className="text-sm text-muted-foreground">{t('গড়', 'Average')}</p></div><div><p className="text-2xl font-bold">{e.highest === null ? '-' : n(e.highest)}</p><p className="text-sm text-muted-foreground">{t('সর্বোচ্চ', 'Highest')}</p></div><div><p className="text-2xl font-bold">{n(e.absent)}</p><p className="text-sm text-muted-foreground">{t('অনুপস্থিত', 'Absent')}</p></div></Card>
          <div className="no-print flex flex-wrap gap-2">{canWrite && <Button variant="outline" onClick={() => setEdit(true)}>{t('নম্বর বদলান', 'Edit marks')}</Button>}<Button variant="outline" onClick={() => window.print()}><Printer />{t('প্রিন্ট', 'Print')}</Button>{!teacher && canWrite && any && <SmsSend path={`/exams/${e.id}/send`} body={() => ({})} label={t('ফল এসএমএস করুন', 'SMS results')} />}</div>
          <table className="khata w-full border-collapse"><thead><tr className="border-b text-left text-sm text-muted-foreground"><th className="w-11 py-2 text-center font-medium">{t('মেধা', 'Rank')}</th><th className="py-2 pl-3 font-medium">{t('নাম', 'Name')}</th><th className="px-3 text-right font-medium">{t(`নম্বর (${n(e.fullMarks)})`, `Marks (${e.fullMarks})`)}</th></tr></thead>
            <tbody>{sorted.map((s) => <tr key={s.id} className="tnum h-12 border-b last:border-0"><td className="text-center font-bold">{s.rank ? n(s.rank) : ''}</td><td className="pl-3"><span className="font-medium">{studentName(s, i)}</span> <span className="text-sm text-muted-foreground">#{n(s.no)}</span></td><td className="px-3 text-right font-semibold">{!s.entered ? <span className="font-normal text-muted-foreground">{t('দেওয়া হয়নি', 'Not entered')}</span> : s.marks === null ? <span className="text-due">{t('অনুপস্থিত', 'Absent')}</span> : n(s.marks)}</td></tr>)}</tbody></table>
        </>
      )}
      {dialog === 'edit' && <ExamForm e={e} close={() => setDialog(null)} />}
      <Confirm open={dialog === 'delete'} onClose={() => setDialog(null)} danger title={t('পরীক্ষা ও সব নম্বর মুছবেন?', 'Delete the exam and all marks?')} action={t('মুছুন', 'Delete')} busy={del.isPending} onConfirm={() => del.mutate()} />
    </Page>
  );
}
export default function ExamPage() {
  const { t } = useI18n();
  const q = useApi<Exam>(`/exams/${useParams<{ id: string }>().id}`);
  return q.data ? <View e={q.data} /> : <Page title={t('পরীক্ষা', 'Exam')} back="/app/exams"><Load q={q}>{() => null}</Load></Page>;
}
