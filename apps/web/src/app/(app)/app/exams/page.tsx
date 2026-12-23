'use client';
import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Empty, Load, Page } from '@/components/app/bits';
import { ExamForm } from '@/components/app/exam-form';
import { useCentre } from '@/components/app/shell';
import { Button } from '@/components/ui/button';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { ExamRow } from '@/lib/types';

export default function Exams() {
  const { t, n, date } = useI18n();
  const { canWrite } = useCentre();
  const [add, setAdd] = useState(false);
  const q = useApi<ExamRow[]>('/exams');
  return (
    <Page wide title={t('পরীক্ষা', 'Exams')} action={canWrite && <Button onClick={() => setAdd(true)}><Plus />{t('যোগ', 'Add')}</Button>}>
      <Load q={q} empty={<Empty>{t('এখনও কোনো পরীক্ষা নেই।', 'No exams yet.')}</Empty>}>{(rows) => <ul className="max-lg:divide-y max-lg:rounded-md max-lg:border max-lg:bg-card lg:grid lg:grid-cols-2 lg:gap-3">{rows.map((e) => <li key={e.id}><Link href={`/app/exams/${e.id}`} className="flex min-h-16 items-center gap-3 px-4 hover:bg-muted/60 lg:rounded-md lg:border lg:bg-card"><span className="min-w-0 flex-1 py-2"><span className="block font-semibold">{e.name}</span><span className="block text-sm text-muted-foreground">{e.batch}, {date(e.date)}</span></span><span className="text-sm text-muted-foreground">{e.entered ? t(`${n(e.entered)} জনের নম্বর`, `${e.entered} marked`) : t('নম্বর বাকি', 'No marks yet')}</span><ChevronRight className="size-4 text-muted-foreground" /></Link></li>)}</ul>}</Load>
      {add && <ExamForm close={() => setAdd(false)} />}
    </Page>
  );
}
