'use client';
import { useState } from 'react';
import { Busy, Field, Page } from '@/components/app/bits';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAction } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

export default function Account() {
  const { t } = useI18n();
  const [f, set] = useState({ current: '', password: '' });
  const m = useAction(() => api.post('/auth/password', f), { done: t('পাসওয়ার্ড বদলেছে। অন্য ফোন থেকে লগআউট হয়েছে।', 'Password changed. Other devices are logged out.'), onDone: () => set({ current: '', password: '' }) });
  return (
    <Page title={t('পাসওয়ার্ড বদলান', 'Change password')} back="/app/more"><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <Field label={t('এখনকার পাসওয়ার্ড', 'Current password')}><Input type="password" required autoComplete="current-password" value={f.current} onChange={(e) => set({ ...f, current: e.target.value })} /></Field>
      <Field label={t('নতুন পাসওয়ার্ড', 'New password')} hint={t('অন্তত ৮ অক্ষর', 'At least 8 characters')}><Input type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={(e) => set({ ...f, password: e.target.value })} /></Field>
      <Busy busy={m.isPending} size="lg" className="w-full">{t('সেভ করুন', 'Save')}</Busy></form></Page>
  );
}
