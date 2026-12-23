'use client';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { AuthPage } from '@/components/app/auth';
import { Busy, Field } from '@/components/app/bits';
import { Input } from '@/components/ui/input';
import { api, clearDevice, errorText } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import type { Me } from '@/lib/types';

/** Only our own pages, so a link cannot send someone to another site after login. */
const nextPath = () => { const n = new URLSearchParams(location.search).get('next') ?? ''; return /^\/(app|admin|invite|start)(?![^/?])/.test(n) ? n : null; };
export default function Login() {
  const { t, lang } = useI18n();
  const [f, set] = useState({ login: '', password: '' });
  const m = useMutation({
    mutationFn: async () => { await api.post('/auth/login', f); return api.get<Me>('/auth/me'); },
    onSuccess: (me) => {
      const queue = localStorage.getItem('bk_queue');
      clearDevice();
      if (queue) localStorage.setItem('bk_queue', queue); // unsent attendance survives an expired login
      location.assign(nextPath() ?? (me.centre ? '/app' : me.user.isPlatformAdmin ? '/admin' : '/start'));
    },
  });
  return (
    <AuthPage title={t('লগইন', 'Log in')}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <Field label={t('ফোন বা ইমেইল', 'Phone or email')}><Input name="login" required autoComplete="username" value={f.login} onChange={(e) => set({ ...f, login: e.target.value })} /></Field>
        <Field label={t('পাসওয়ার্ড', 'Password')}><Input name="password" type="password" required autoComplete="current-password" value={f.password} onChange={(e) => set({ ...f, password: e.target.value })} /></Field>
        {m.error && <p role="alert" className="text-destructive">{errorText(m.error, lang)}</p>}
        <Busy busy={m.isPending || m.isSuccess} size="lg" className="w-full">{t('লগইন করুন', 'Log in')}</Busy>
      </form>
      <p className="flex justify-between"><Link className="py-2 font-medium text-primary hover:underline" href="/forgot">{t('পাসওয়ার্ড ভুলে গেছেন?', 'Forgot password?')}</Link><Link className="py-2 font-medium text-primary hover:underline" href="/signup">{t('নতুন অ্যাকাউন্ট', 'New account')}</Link></p>
    </AuthPage>
  );
}
