'use client';
import { useMutation } from '@tanstack/react-query';
import { AuthPage } from '@/components/app/auth';
import { Busy } from '@/components/app/bits';
import { api, clearDevice, errorText } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import type { Me } from '@/lib/types';

/** Needs a tap, because mail scanners open links by themselves and would use the link up. */
export default function Verify() {
  const { t, lang } = useI18n();
  const m = useMutation({
    mutationFn: async () => { await api.post('/auth/verify-email', { token: new URLSearchParams(location.search).get('token') ?? '' }); return api.get<Me>('/auth/me'); },
    onSuccess: (me) => { clearDevice(); location.replace(me.centre ? '/app' : '/start'); },
  });
  return (
    <AuthPage title={t('ইমেইল নিশ্চিত করুন', 'Confirm your email')} intro={t('বোতামটি চাপলেই অ্যাকাউন্ট চালু হবে।', 'Tap the button to start your account.')}>
      {m.error && <p role="alert" className="text-destructive">{errorText(m.error, lang)}</p>}
      <Busy busy={m.isPending || m.isSuccess} size="lg" className="w-full" onClick={() => m.mutate()}>{t('নিশ্চিত করুন', 'Confirm')}</Busy>
    </AuthPage>
  );
}
