'use client';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { AuthPage } from '@/components/app/auth';
import { Busy, Card, Field, Load } from '@/components/app/bits';
import { SignupForm } from '@/components/app/signup-form';
import { Input } from '@/components/ui/input';
import { api, errorText } from '@/lib/api';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

function Waitlist() {
  const { t, lang } = useI18n();
  const [f, set] = useState({ name: '', phone: '', email: '', centreName: '', area: '', students: '' });
  const m = useMutation({ mutationFn: () => api.post('/auth/waitlist', { ...f, students: Number(f.students) }) });
  if (m.isSuccess) return <Card role="status"><h2 className="text-lg font-semibold">{t('নাম লেখা হয়েছে', 'You are on the list')}</h2><p>{t('আপনার পালা এলে ইমেইলে লিংক পাঠাব।', 'We will email you a link when it is your turn.')}</p></Card>;
  const input = (k: keyof typeof f, label: string, p: object = {}) => <Field label={label}><Input name={k} required value={f[k]} onChange={(e) => set({ ...f, [k]: e.target.value })} {...p} /></Field>;
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      {input('name', t('আপনার নাম', 'Your name'), { autoComplete: 'name' })}
      {input('phone', t('মোবাইল নম্বর', 'Mobile number'), { type: 'tel', autoComplete: 'tel' })}
      {input('email', t('ইমেইল', 'Email'), { type: 'email', autoComplete: 'email' })}
      {input('centreName', t('কোচিং সেন্টারের নাম', 'Coaching centre name'))}
      {input('area', t('এলাকা', 'Area'))}
      {input('students', t('আনুমানিক শিক্ষার্থী সংখ্যা', 'About how many students?'), { type: 'number', min: 1, max: 10000, inputMode: 'numeric' })}
      {m.error && <p role="alert" className="text-destructive">{errorText(m.error, lang)}</p>}
      <Busy busy={m.isPending} size="lg" className="w-full">{t('তালিকায় নাম লিখুন', 'Join the waiting list')}</Busy>
    </form>
  );
}
export default function Signup() {
  const { t } = useI18n();
  const q = useApi<{ signupMode: 'OPEN' | 'WAITLIST' }>('/auth/mode');
  const wait = q.data?.signupMode === 'WAITLIST';
  return (
    <AuthPage title={wait ? t('অপেক্ষমাণ তালিকা', 'Waiting list') : t('ফ্রি শুরু করুন', 'Start free')} intro={q.data && (wait ? t('এখন অল্প কিছু সেন্টার নিয়ে কাজ করছি। নাম লিখে রাখুন।', 'We are working with a few centres first. Leave your details.') : t('৩০ দিন ফ্রি। কার্ড লাগবে না।', '30 days free. No card needed.'))}>
      <Load q={q}>{() => (wait ? <Waitlist /> : <SignupForm />)}</Load>
    </AuthPage>
  );
}
