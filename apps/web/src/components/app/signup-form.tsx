'use client';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { normalizePhone } from '@batchkhata/shared/client';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { api, errorText } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Busy, Card, Field } from './bits';

export function SignupForm({ invite, defaults }: { invite?: string; defaults?: { name?: string; phone?: string; email?: string } }) {
  const { t, lang } = useI18n();
  const [f, set] = useState({ name: defaults?.name ?? '', phone: defaults?.phone ?? '', email: defaults?.email ?? '', password: '' });
  const [terms, setTerms] = useState(false);
  const [bad, setBad] = useState<string[]>([]);
  const m = useMutation({ mutationFn: () => api.post('/auth/signup', { ...f, acceptTerms: terms, invite, lang }) });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    // Quick checks for a friendly message. The API checks everything again.
    const ok = { name: !!f.name.trim(), phone: !!normalizePhone(f.phone), email: /^\S+@\S+\.\S+$/.test(f.email.trim()), password: f.password.length >= 8, acceptTerms: terms };
    const wrong = Object.entries(ok).filter(([, v]) => !v).map(([k]) => k);
    setBad(wrong);
    if (!wrong.length) m.mutate();
  };
  if (m.isSuccess) return (
    <Card className="space-y-2" role="status"><h2 className="text-lg font-semibold">{t('ইমেইল দেখুন', 'Check your email')}</h2>
      <p>{t(`${f.email} ঠিকানায় একটি লিংক পাঠানো হয়েছে। লিংকটি খুললে অ্যাকাউন্ট চালু হবে।`, `We sent a link to ${f.email}. Open it to start your account.`)}</p>
      <p className="text-sm text-muted-foreground">{t('৫ মিনিটে না পেলে স্প্যাম ফোল্ডার দেখুন। এই ফোন বা ইমেইলে আগে অ্যাকাউন্ট থাকলে ', 'Nothing in 5 minutes? Look in spam. If you already have an account with this phone or email, ')}<Link className="font-medium text-primary hover:underline" href="/login">{t('লগইন করুন', 'log in')}</Link>{t('।', '.')}</p></Card>
  );
  const err = (k: string, bn: string, en: string) => (bad.includes(k) ? t(bn, en) : undefined);
  const put = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label={t('আপনার নাম', 'Your name')} error={err('name', 'নাম লিখুন', 'Enter your name')}><Input name="name" autoComplete="name" value={f.name} onChange={put('name')} /></Field>
      <Field label={t('মোবাইল নম্বর', 'Mobile number')} error={err('phone', 'সঠিক মোবাইল নম্বর লিখুন, যেমন 01712345678', 'Enter a mobile number like 01712345678')}><Input name="phone" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={put('phone')} aria-invalid={!!f.phone && f.phone.length > 10 && !normalizePhone(f.phone)} /></Field>
      <Field label={t('ইমেইল', 'Email')} error={err('email', 'সঠিক ইমেইল লিখুন', 'Enter a valid email')} hint={t('এখানে নিশ্চিত করার লিংক যাবে', 'We send a confirmation link here')}><Input name="email" type="email" autoComplete="email" value={f.email} onChange={put('email')} /></Field>
      <Field label={t('পাসওয়ার্ড', 'Password')} error={err('password', 'অন্তত ৮ অক্ষর দিন', 'Use at least 8 characters')} hint={t('অন্তত ৮ অক্ষর', 'At least 8 characters')}><Input name="password" type="password" autoComplete="new-password" value={f.password} onChange={put('password')} /></Field>
      <div><label className="flex items-start gap-3"><Checkbox className="mt-1 size-5" checked={terms} onCheckedChange={(v) => setTerms(v === true)} name="terms" /><span>{t('আমি ', 'I accept the ')}<Link className="font-medium text-primary hover:underline" href={lang === 'en' ? '/en/terms' : '/terms'} target="_blank">{t('শর্তাবলি', 'terms')}</Link>{t(' ও ', ' and ')}<Link className="font-medium text-primary hover:underline" href={lang === 'en' ? '/en/privacy' : '/privacy'} target="_blank">{t('গোপনীয়তা নীতি', 'privacy policy')}</Link>{t(' মেনে নিচ্ছি', '')}</span></label>{bad.includes('acceptTerms') && <p role="alert" className="mt-1 text-sm text-destructive">{t('শর্ত মেনে নিতে হবে', 'You need to accept the terms')}</p>}</div>
      {m.error && <p role="alert" className="text-destructive">{errorText(m.error, lang)}</p>}
      <Busy busy={m.isPending} size="lg" className="w-full">{t('অ্যাকাউন্ট খুলুন', 'Create account')}</Busy>
    </form>
  );
}
