'use client';
import { useState, type ReactNode } from 'react';
import { addMonths, dhakaDate, dhakaMonth, monthOf, normalizePhone, parseTaka } from '@batchkhata/shared/client';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useBatches } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Student } from '@/lib/types';
import { Busy, Field, MoneyInput, Select } from './bits';
import { useCentre } from './shell';

export interface EnrolValue { batchId: string; startDate: string; billFromMonth: string; discount: string; discountReason: string; opening: string }
export const newEnrol = (batchId = ''): EnrolValue => ({ batchId, startDate: dhakaDate(new Date()), billFromMonth: '', discount: '', discountReason: '', opening: '' });
export const enrolBody = (e: EnrolValue) => ({ batchId: e.batchId, startDate: e.startDate, billFromMonth: e.billFromMonth || null, discountPaisa: parseTaka(e.discount || '0') ?? -1, discountReason: e.discountReason || null, openingDuePaisa: parseTaka(e.opening || '0') ?? -1 });

export function EnrolFields({ value: v, onChange, skip = [], optional }: { value: EnrolValue; onChange: (v: EnrolValue) => void; skip?: string[]; optional?: boolean }) {
  const { t, taka, month } = useI18n();
  const { owner } = useCentre();
  const batches = useBatches();
  const now = dhakaMonth(new Date());
  const joined = monthOf(v.startDate || dhakaDate(new Date()));
  const first = joined > now ? joined : now;
  const put = (x: Partial<EnrolValue>) => onChange({ ...v, ...x });
  return (
    <>
      <Field label={t('ব্যাচ', 'Batch')} hint={!batches.data?.length && batches.isSuccess ? t('আগে একটি ব্যাচ যোগ করুন', 'Add a batch first') : undefined}><Select name="batch" value={v.batchId} required={!optional} onChange={(e) => put({ batchId: e.target.value })}><option value="">{optional ? t('পরে বাছব', 'Choose later') : t('ব্যাচ বাছুন', 'Choose a batch')}</option>{batches.data?.filter((b) => !skip.includes(b.id)).map((b) => <option key={b.id} value={b.id}>{b.name} ({taka(b.feePaisa ?? 0)})</option>)}</Select></Field>
      {v.batchId && <>
        <Field label={t('ভর্তির তারিখ', 'Join date')}><Input type="date" required value={v.startDate} onChange={(e) => put({ startDate: e.target.value, billFromMonth: '' })} /></Field>
        <Field label={t('কোন মাস থেকে বেতন?', 'Charge from which month?')} hint={t('প্রথম মাসের পুরো বেতন ধরা হবে', 'The first month is charged in full')}><Select value={v.billFromMonth || first} onChange={(e) => put({ billFromMonth: e.target.value })}>{[...new Set([...(joined < now ? [joined] : []), ...[-2, -1, 0, 1].map((d) => addMonths(first, d)).filter((m) => m >= joined)])].sort().map((m) => <option key={m} value={m}>{month(m)}</option>)}</Select></Field>
        {owner && <Field label={t('মাসিক ছাড়', 'Monthly discount')}><MoneyInput value={v.discount} onChange={(discount) => put({ discount })} /></Field>}
        {!!parseTaka(v.discount) && <Field label={t('ছাড়ের কারণ', 'Reason for the discount')}><Input required maxLength={200} value={v.discountReason} onChange={(e) => put({ discountReason: e.target.value })} /></Field>}
        <Field label={t('খাতার আগের বকেয়া', 'Old due from your khata')} hint={t('না থাকলে খালি রাখুন', 'Leave empty if none')}><MoneyInput value={v.opening} onChange={(opening) => put({ opening })} /></Field>
      </>}
    </>
  );
}
export function StudentForm({ s, busy, onSave, children, action }: { s?: Student; busy: boolean; onSave: (body: object) => void; children?: ReactNode; action: string }) {
  const { t } = useI18n();
  const [f, set] = useState({ name: s?.name ?? '', className: s?.className ?? '', school: s?.school ?? '', guardianName: s?.guardianName ?? '', guardianPhone: s?.guardianPhone ?? '' });
  const [off, setOff] = useState(s?.smsOptOut ?? false);
  const [tried, setTried] = useState(false);
  const put = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const badPhone = !normalizePhone(f.guardianPhone);
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setTried(true); if (!badPhone) onSave({ ...f, smsOptOut: off }); }}>
      <Field label={t('শিক্ষার্থীর নাম', 'Student name')}><Input name="name" required maxLength={100} value={f.name} onChange={put('name')} /></Field>
      <Field label={t('অভিভাবকের মোবাইল', 'Guardian mobile')} error={tried && badPhone ? t('সঠিক মোবাইল নম্বর লিখুন, যেমন 01712345678', 'Enter a mobile number like 01712345678') : undefined}><Input name="guardianPhone" type="tel" inputMode="tel" required value={f.guardianPhone} onChange={put('guardianPhone')} /></Field>
      <Field label={t('অভিভাবকের নাম', 'Guardian name')}><Input name="guardianName" maxLength={100} value={f.guardianName} onChange={put('guardianName')} /></Field>
      <div className="grid grid-cols-2 gap-3"><Field label={t('শ্রেণি', 'Class')}><Input name="className" maxLength={40} value={f.className} onChange={put('className')} /></Field><Field label={t('স্কুল', 'School')}><Input name="school" maxLength={120} value={f.school} onChange={put('school')} /></Field></div>
      {children}
      <label className="flex min-h-11 items-center justify-between gap-3"><span>{t('এই অভিভাবককে এসএমএস পাঠাবেন না', 'Do not send SMS to this guardian')}</span><Switch checked={off} onCheckedChange={setOff} /></label>
      <Busy busy={busy} size="lg" className="w-full">{action}</Busy>
    </form>
  );
}
