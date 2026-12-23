'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Page } from '@/components/app/bits';
import { EnrolFields, enrolBody, newEnrol, StudentForm } from '@/components/app/student-form';
import { api } from '@/lib/api';
import { useAction } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

export default function NewStudent() {
  const { t } = useI18n();
  const router = useRouter();
  const [e, setE] = useState(newEnrol(useSearchParams().get('batch') ?? ''));
  const m = useAction((b: object) => api.post<{ id: string }>('/students', { ...b, enrolment: e.batchId ? enrolBody(e) : null }), { done: t('শিক্ষার্থী যোগ হয়েছে', 'Student added'), onDone: (r) => router.replace(`/app/students/${r.id}`) });
  return <Page title={t('নতুন শিক্ষার্থী', 'New student')} back="/app/students"><StudentForm busy={m.isPending} action={t('যোগ করুন', 'Add student')} onSave={(b) => m.mutate(b)}><EnrolFields value={e} onChange={setE} optional /></StudentForm></Page>;
}
