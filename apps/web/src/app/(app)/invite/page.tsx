'use client';
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { Role } from '@batchkhata/shared/client';
import { AuthPage } from '@/components/app/auth';
import { Busy, Card, Load } from '@/components/app/bits';
import { SignupForm } from '@/components/app/signup-form';
import { api, clearDevice, errorText } from '@/lib/api';
import { useMe } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

type Info = { kind: 'STAFF'; name: string; role: Role; centreName: string } | { kind: 'OWNER'; name: string; phone: string; email: string; centreName: string };
export default function Invite() {
  const { t, lang } = useI18n();
  const token = typeof window === 'undefined' ? '' : new URLSearchParams(location.search).get('token') ?? '';
  const q = useQuery({ queryKey: ['invite', token], queryFn: () => api.post<Info>('/auth/invite-info', { token }) });
  const me = useMe();
  const accept = useMutation({ mutationFn: () => api.post('/auth/accept-invite', { token }), onSuccess: () => { clearDevice(); location.replace('/app'); } });
  const role = (r: Role) => ({ OWNER: t('মালিক', 'owner'), ASSISTANT: t('অফিস সহকারী', 'office assistant'), TEACHER: t('শিক্ষক', 'teacher') })[r];
  return (
    <AuthPage title={t('আমন্ত্রণ', 'Invitation')}>
      <Load q={q}>{(d) => (
        <>
          <Card>{d.kind === 'STAFF' ? t(`${d.name}, আপনাকে "${d.centreName}" সেন্টারে ${role(d.role)} হিসেবে আমন্ত্রণ জানানো হয়েছে।`, `${d.name}, you are invited to "${d.centreName}" as ${role(d.role)}.`) : t(`${d.name}, "${d.centreName}" এর জন্য অ্যাকাউন্ট খুলুন।`, `${d.name}, create the account for "${d.centreName}".`)}</Card>
          {me.data && d.kind === 'STAFF' ? (
            <div className="space-y-3"><p>{t(`আপনি ${me.data.user.name} নামে লগইন আছেন।`, `You are logged in as ${me.data.user.name}.`)}</p>{accept.error && <p role="alert" className="text-destructive">{errorText(accept.error, lang)}</p>}<Busy busy={accept.isPending} size="lg" className="w-full" onClick={() => accept.mutate()}>{t('যোগ দিন', 'Join')}</Busy></div>
          ) : (
            <>{d.kind === 'STAFF' && <p>{t('আগে থেকেই অ্যাকাউন্ট আছে? ', 'Already have an account? ')}<Link className="font-medium text-primary hover:underline" href={`/login?next=${encodeURIComponent(`/invite?token=${token}`)}`}>{t('লগইন করুন', 'Log in')}</Link></p>}<SignupForm invite={token} defaults={d.kind === 'OWNER' ? d : { name: d.name }} /></>
          )}
        </>
      )}</Load>
    </AuthPage>
  );
}
