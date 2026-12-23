'use client';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { AuthPage } from '@/components/app/auth';
import { Busy, Card, Field } from '@/components/app/bits';
import { Input } from '@/components/ui/input';
import { api, errorText } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

export default function Forgot() {
  const { t, lang } = useI18n();
  const [email, setEmail] = useState('');
  const m = useMutation({ mutationFn: () => api.post('/auth/forgot', { email, lang }) });
  return (
    <AuthPage title={t('পাসওয়ার্ড ভুলে গেছেন?', 'Forgot password?')}>
      {m.isSuccess ? <Card role="status">{t('এই ইমেইলে অ্যাকাউন্ট থাকলে একটি লিংক পাঠানো হয়েছে। লিংকটি ১ ঘণ্টা কাজ করবে।', 'If this email has an account, we sent a link. It works for 1 hour.')}</Card> : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          <Field label={t('ইমেইল', 'Email')}><Input name="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          {m.error && <p role="alert" className="text-destructive">{errorText(m.error, lang)}</p>}
          <Busy busy={m.isPending} size="lg" className="w-full">{t('লিংক পাঠান', 'Send link')}</Busy>
        </form>
      )}
    </AuthPage>
  );
}
