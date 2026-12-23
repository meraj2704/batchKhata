'use client';
import { Copy, Share2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ROLES, type Role } from '@batchkhata/shared/client';
import { Busy, Card, Confirm, Field, Load, Menu, Page, Section, Select } from '@/components/app/bits';
import { useCentre } from '@/components/app/shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Member } from '@/lib/types';

export default function Staff() {
  const { t, n, time } = useI18n();
  const { centre, canWrite } = useCentre();
  const members = useApi<Member[]>('/centre/members');
  const invites = useApi<{ id: string; name: string; role: Role; expiresAt: string }[]>('/centre/invitations');
  const [f, set] = useState<{ name: string; role: Role }>({ name: '', role: 'TEACHER' });
  const [link, setLink] = useState<string | null>(null);
  const [off, setOff] = useState<Member | null>(null);
  const role = (r: Role) => ({ OWNER: t('মালিক', 'Owner'), ASSISTANT: t('অফিস সহকারী', 'Office assistant'), TEACHER: t('শিক্ষক', 'Teacher') })[r];
  const invite = useAction(() => api.post<{ url: string }>('/centre/invitations', f), { onDone: (r) => { setLink(r.url); set({ ...f, name: '' }); } });
  const revoke = useAction((id: string) => api.del(`/centre/invitations/${id}`), { done: t('আমন্ত্রণ বাতিল হয়েছে', 'Invitation cancelled') });
  const change = useAction((x: { id: string; body: object }) => api.put(`/centre/members/${x.id}`, x.body), { done: t('সেভ হয়েছে', 'Saved'), onDone: () => setOff(null) });
  const text = t(`${centre.name}: BatchKhata-তে যোগ দিন (৭ দিন কাজ করবে) `, `${centre.name}: join on BatchKhata (works for 7 days) `);
  return (
    <Page wide title={t('শিক্ষক ও স্টাফ', 'Teachers and staff')} back="/app/more">
      <div className="grid items-start gap-4 lg:grid-cols-2">
      {canWrite && <Card className="space-y-4"><h2 className="text-lg font-semibold">{t('আমন্ত্রণ জানান', 'Invite someone')}</h2>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); invite.mutate(); }}><Field label={t('নাম', 'Name')}><Input name="name" required maxLength={100} value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /></Field><Field label={t('দায়িত্ব', 'Role')} hint={{ TEACHER: t('শুধু নিজের ব্যাচ, হাজিরা ও নম্বর। টাকার হিসাব দেখবেন না।', 'Own batches, attendance and marks only. Sees no money.'), ASSISTANT: t('শিক্ষার্থী, ফি, হাজিরা, এসএমএস। ছাড়, বাতিল ও সেটিংস পারবেন না।', 'Students, fees, attendance, SMS. No discounts, reversals or settings.'), OWNER: t('সব কিছু করতে পারবেন।', 'Can do everything.') }[f.role]}><Select name="role" value={f.role} onChange={(e) => set({ ...f, role: e.target.value as Role })}>{['TEACHER', 'ASSISTANT', 'OWNER'].map((r) => <option key={r} value={r}>{role(r as Role)}</option>)}</Select></Field><Busy busy={invite.isPending} className="w-full">{t('লিংক তৈরি করুন', 'Create link')}</Busy></form>
        {link && <div className="space-y-2 rounded-md bg-muted p-3"><p className="text-sm">{t('লিংকটি শুধু এই একবার দেখা যাবে। এখনই পাঠিয়ে দিন।', 'This link is shown only once. Send it now.')}</p><p data-testid="invite-link" className="text-sm break-all">{link}</p><div className="flex gap-2"><Button size="sm" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success(t('কপি হয়েছে', 'Copied')), () => toast.error(t('কপি হয়নি', 'Could not copy')))}><Copy />{t('কপি', 'Copy')}</Button><Button asChild size="sm" variant="outline"><a href={`https://wa.me/?text=${encodeURIComponent(text + link)}`} target="_blank" rel="noreferrer"><Share2 />WhatsApp</a></Button></div></div>}</Card>}
      <div className="space-y-4"><Section title={t('যারা আছেন', 'Members')}><Load q={members}>{(rows) => <ul className="khata">{rows.map((m) => <li key={m.id} className="flex min-h-14 items-center gap-2 pl-4"><span className="min-w-0 flex-1 py-2"><span className="block font-medium">{m.name}{!m.active && <span className="ml-2 text-sm text-due">{t('বন্ধ', 'Off')}</span>}</span><span className="tnum block truncate text-sm text-muted-foreground">{role(m.role)}{m.phone && `, ${n(m.phone)}`}</span></span>{canWrite && m.id !== centre.memberId && <Menu items={[...ROLES.filter((r) => r !== m.role).map((r) => ({ label: t(`${role(r)} করুন`, `Make ${role(r).toLowerCase()}`), onSelect: () => change.mutate({ id: m.id, body: { role: r } }) })), m.active ? { label: t('প্রবেশ বন্ধ করুন', 'Turn off access'), danger: true, onSelect: () => setOff(m) } : { label: t('আবার চালু করুন', 'Turn on access'), onSelect: () => change.mutate({ id: m.id, body: { active: true } }) }]} />}</li>)}</ul>}</Load></Section>
      {!!invites.data?.length && <Section title={t('অপেক্ষায় থাকা আমন্ত্রণ', 'Open invitations')}><ul className="khata">{invites.data.map((x) => <li key={x.id} className="flex min-h-14 items-center justify-between gap-2 px-4"><span>{x.name}, {role(x.role)}<span className="block text-sm text-muted-foreground">{t('মেয়াদ', 'Until')} {time(x.expiresAt)}</span></span><Button size="sm" variant="outline" onClick={() => revoke.mutate(x.id)}>{t('বাতিল', 'Cancel')}</Button></li>)}</ul></Section>}
      </div></div>
      <Confirm open={!!off} onClose={() => setOff(null)} danger title={t(`${off?.name}-এর প্রবেশ বন্ধ করবেন?`, `Turn off access for ${off?.name}?`)} action={t('বন্ধ করুন', 'Turn off')} busy={change.isPending} onConfirm={() => change.mutate({ id: off!.id, body: { active: false } })}><p>{t('সাথে সাথে আর ঢুকতে পারবেন না। আগের হিসাব থাকবে।', 'They lose access at once. Past records stay.')}</p></Confirm>
    </Page>
  );
}
