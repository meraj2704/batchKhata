'use client';
import { useState } from 'react';
import { AuthPage } from '@/components/app/auth';
import { Busy, Card, Field, Load } from '@/components/app/bits';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { api, clearDevice } from '@/lib/api';
import { useAction, useMe } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

function PhoneCode({ phone }: { phone: string }) {
  const { t } = useI18n();
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const send = useAction(() => api.post('/auth/phone/send'), { onDone: () => setSent(true) });
  const check = useAction(() => api.post('/auth/phone/verify', { code }));
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); check.mutate(); }}>
      <p>{t(`${phone} নম্বরে ৬ সংখ্যার কোড পাঠাব।`, `We will send a 6-digit code to ${phone}.`)}</p>
      {sent && <Field label={t('কোড', 'Code')}><Input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} /></Field>}
      {sent && <Busy busy={check.isPending} size="lg" className="w-full">{t('যাচাই করুন', 'Verify')}</Busy>}
      <Busy type="button" variant={sent ? 'outline' : 'default'} size="lg" className="w-full" busy={send.isPending} onClick={() => send.mutate()}>{sent ? t('আবার পাঠান', 'Send again') : t('কোড পাঠান', 'Send code')}</Busy>
    </form>
  );
}
function CentreForm() {
  const { t } = useI18n();
  const [f, set] = useState({ name: '', area: '', students: '' });
  const [consent, setConsent] = useState(false);
  const m = useAction(() => api.post('/centres', { ...f, students: Number(f.students), guardianConsent: consent }), { onDone: () => { clearDevice(); location.replace('/app'); } });
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <Field label={t('সেন্টারের নাম', 'Centre name')}><Input name="name" required maxLength={100} value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /></Field>
      <Field label={t('এলাকা', 'Area')} hint={t('যেমন: উত্তরা, ঢাকা', 'Example: Uttara, Dhaka')}><Input name="area" required maxLength={100} value={f.area} onChange={(e) => set({ ...f, area: e.target.value })} /></Field>
      <Field label={t('আনুমানিক শিক্ষার্থী সংখ্যা', 'About how many students?')}><Input name="students" type="number" inputMode="numeric" min={1} max={10000} required value={f.students} onChange={(e) => set({ ...f, students: e.target.value })} /></Field>
      <label className="flex items-start gap-3"><Checkbox className="mt-1 size-5" checked={consent} onCheckedChange={(v) => setConsent(v === true)} name="consent" /><span>{t('শিক্ষার্থীর তথ্য রাখা ও এসএমএস পাঠানোর জন্য আমার কাছে অভিভাবকদের সম্মতি আছে', 'I have the guardians’ agreement to store student data and send SMS')}</span></label>
      <Busy busy={m.isPending || m.isSuccess} disabled={!consent} size="lg" className="w-full">{t('সেন্টার খুলুন', 'Create centre')}</Busy>
    </form>
  );
}
export default function Start() {
  const { t } = useI18n();
  const me = useMe();
  return (
    <AuthPage title={t('আপনার সেন্টার', 'Your centre')} intro={t('৩০ দিন ফ্রি ট্রায়াল এখনই শুরু হবে।', 'Your 30-day free trial starts now.')}>
      <Load q={me}>{(d) => d.canCreateCentre ? (d.phoneCodeRequired && !d.user.phoneVerified ? <PhoneCode phone={d.user.phone} /> : <CentreForm />) : (
        <Card className="space-y-3"><p>{d.centres.length ? t('আপনার সেন্টার আগেই আছে।', 'You already have a centre.') : t('আপনি এখন কোনো সেন্টারে নেই। মালিকের কাছ থেকে নতুন আমন্ত্রণ লিংক নিন।', 'You are not in any centre now. Ask the owner for a new invitation link.')}</p>
          {d.centres.map((c) => <Button key={c.id} className="w-full" onClick={async () => { await api.post('/auth/switch-centre', { centreId: c.id }); clearDevice(); location.replace('/app'); }}>{c.name}</Button>)}
          <Button variant="outline" onClick={async () => { await api.post('/auth/logout'); clearDevice(); location.replace('/login'); }}>{t('লগআউট', 'Log out')}</Button></Card>
      )}</Load>
    </AuthPage>
  );
}
