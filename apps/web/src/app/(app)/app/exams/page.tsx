'use client';
import { ClipboardList, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Empty, Load, Page } from '@/components/app/bits';
import { ExamForm } from '@/components/app/exam-form';
import { useCentre } from '@/components/app/shell';
import { Button } from '@/components/ui/button';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { ExamRow } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function Exams() {
  const { t, n, date } = useI18n();
  const { canWrite } = useCentre();
  const router = useRouter();
  const asked = !!useSearchParams().get('new') && canWrite; // the New button in the header
  const [add, setAdd] = useState(false);
  const q = useApi<ExamRow[]>('/exams');
  return (
    <Page wide title={t('পরীক্ষা', 'Exams')} action={canWrite && <Button onClick={() => setAdd(true)}><Plus />{t('যোগ', 'Add')}</Button>}>
      <Load q={q} empty={<Empty>{t('এখনও কোনো পরীক্ষা নেই।', 'No exams yet.')}</Empty>}>{(rows) => <ul className="max-lg:khata lg:grid lg:grid-cols-2 lg:gap-4 xl:grid-cols-3">{rows.map((e) => <li key={e.id}><Link href={`/app/exams/${e.id}`} className="flex min-h-16 items-center gap-3 px-4 max-lg:hover:bg-muted/60 lg:surface lg:p-4 lg:transition-shadow lg:hover:shadow-lift"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary-soft text-primary"><ClipboardList className="size-5" /></span><span className="min-w-0 flex-1 py-2"><span className="block truncate font-semibold">{e.name}</span><span className="block truncate text-sm text-muted-foreground">{e.batch}, {date(e.date)}</span></span><span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-sm font-medium', e.entered ? 'bg-paid-soft text-paid' : 'bg-warn-bg text-warn')}>{e.entered ? t(`${n(e.entered)} জনের নম্বর`, `${e.entered} marked`) : t('নম্বর বাকি', 'No marks yet')}</span></Link></li>)}</ul>}</Load>
      {(add || asked) && <ExamForm close={() => { setAdd(false); if (asked) router.replace('/app/exams', { scroll: false }); }} />}
    </Page>
  );
}
