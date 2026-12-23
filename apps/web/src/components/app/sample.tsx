'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useAction } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { Busy, Confirm } from './bits';

export function SampleButton({ loaded }: { loaded: boolean }) {
  const { t } = useI18n();
  const [ask, setAsk] = useState(false);
  const load = useAction(() => api.post('/centre/sample'), { done: t('নমুনা তথ্য যোগ হয়েছে', 'Sample data added') });
  const remove = useAction(() => api.del('/centre/sample'), { done: t('নমুনা তথ্য মুছে গেছে', 'Sample data removed'), onDone: () => setAsk(false) });
  if (!loaded) return <Busy variant="outline" busy={load.isPending} onClick={() => load.mutate()}>{t('নমুনা তথ্য দিয়ে দেখুন', 'Try with sample data')}</Busy>;
  return <><Button variant="outline" onClick={() => setAsk(true)}>{t('নমুনা তথ্য মুছুন', 'Remove sample data')}</Button><Confirm open={ask} onClose={() => setAsk(false)} title={t('নমুনা তথ্য মুছবেন?', 'Remove sample data?')} action={t('মুছুন', 'Remove')} danger busy={remove.isPending} onConfirm={() => remove.mutate()}><p>{t('শুধু নমুনা শিক্ষার্থী ও তাদের হিসাব মুছবে। আপনার আসল তথ্য থাকবে।', 'Only the invented students and their records go. Your real data stays.')}</p></Confirm></>;
}
