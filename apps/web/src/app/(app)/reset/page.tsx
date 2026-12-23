'use client';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { AuthPage } from '@/components/app/auth';
import { Busy, Card, Field } from '@/components/app/bits';
import { Input } from '@/components/ui/input';
import { api, errorText } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

export default function Reset() {
  const { t, lang } = useI18n();
  const [password, setPassword] = useState('');
  const m = useMutation({ mutationFn: () => api.post('/auth/reset', { token: new URLSearchParams(location.search).get('token') ?? '', password }) });
  return (
    <AuthPage title={t('নতুন পাসওয়ার্ড', 'New password')}>
      {m.isSuccess ? <Card role="status">{t('পাসওয়ার্ড বদলেছে। ', 'Password changed. ')}<Link className="font-medium text-primary hover:underline" href="/login">{t('লগইন করুন', 'Log in')}</Link></Card> : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          <Field label={t('নতুন পাসওয়ার্ড', 'New password')} hint={t('অন্তত ৮ অক্ষর', 'At least 8 characters')}><Input name="password" type="password" minLength={8} required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          {m.error && <p role="alert" className="text-destructive">{errorText(m.error, lang)}</p>}
          <Busy busy={m.isPending} size="lg" className="w-full">{t('পাসওয়ার্ড বদলান', 'Change password')}</Busy>
        </form>
      )}
    </AuthPage>
  );
}
