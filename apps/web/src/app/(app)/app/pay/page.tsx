'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { parseTaka, SMS_PRICE_PAISA, type Method } from '@batchkhata/shared/client';
import { Busy, Card, Confirm, DueStatus, Field, Load, MethodPick, MoneyInput, Page, studentName, takaText } from '@/components/app/bits';
import { useCentre } from '@/components/app/shell';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { api, ApiError } from '@/lib/api';
import { useAction, useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Receipt, Student } from '@/lib/types';
import { uuid } from '@/lib/utils';

function Form({ s }: { s: Student }) {
  const i = useI18n();
  const { t, n, taka, month } = i;
  const { centre, me } = useCentre();
  const router = useRouter();
  const [amount, setAmount] = useState(s.duePaisa ? takaText(s.duePaisa) : '');
  const [method, setMethod] = useState<Method>('CASH');
  const [trxId, setTrx] = useState('');
  const [sms, setSms] = useState(centre.autoReceiptSms && !s.smsOptOut);
  const [used, setUsed] = useState<{ receiptNo: number; student: string } | null>(null);
  // One key for one intended payment: a second tap or a retry after a lost answer cannot charge twice.
  const key = useRef<{ id: string; for: string }>(null);
  const paisa = parseTaka(amount);
  const pay = useAction((allowDuplicateTrx: boolean) => {
    const what = `${paisa}|${method}|${trxId}`;
    if (key.current?.for !== what) key.current = { id: uuid(), for: what };
    return api.post<Receipt>('/fees/payments', { studentId: s.id, amountPaisa: paisa, method, trxId: method === 'CASH' ? null : trxId, idempotencyKey: key.current.id, sendSms: sms, allowDuplicateTrx });
  }, {
    onDone: (r) => router.replace(`/app/receipt?id=${r.id}&new=1`),
    onError: (e) => { if (e instanceof ApiError && e.code === 'DUPLICATE_TRX') { setUsed(e.details as typeof used); return true; } },
  });
  const open = s.dues!.filter((d) => d.duePaisa > 0);
  const extra = paisa ? paisa - s.duePaisa! : 0;
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (paisa) pay.mutate(false); }}>
      <Card><div className="flex items-baseline justify-between gap-3"><span className="text-lg font-semibold">{studentName(s, i)}</span><span className="tnum text-xl font-bold text-due">{taka(s.duePaisa!)}</span></div>
        <ul className="mt-2 text-sm">{open.map((d) => <li key={d.id} className="tnum flex justify-between gap-2 py-0.5"><span>{d.kind === 'OPENING' ? t('আগের বকেয়া', 'Old due') : month(d.month)}, {d.batch}</span><span className="flex gap-2">{d.status === 'PARTIAL' && <DueStatus status="PARTIAL" />}{taka(d.duePaisa)}</span></li>)}</ul>
        {s.advancePaisa! > 0 && <p className="tnum text-sm text-paid">{t('অগ্রিম আছে', 'Advance')} {taka(s.advancePaisa!)}</p>}</Card>
      <Field label={t('কত টাকা পেলেন?', 'Amount received')} error={amount && !paisa ? t('সঠিক টাকার অঙ্ক লিখুন', 'Enter a valid amount') : undefined}
        hint={paisa && extra > 0 ? t(`${taka(extra)} অগ্রিম থাকবে`, `${taka(extra)} stays as advance`) : paisa && extra < 0 ? t(`${taka(-extra)} বাকি থাকবে`, `${taka(-extra)} will still be due`) : undefined}><MoneyInput name="amount" autoFocus value={amount} onChange={setAmount} className="tnum h-14 pl-8 text-2xl font-bold" /></Field>
      <Field label={t('কীভাবে দিলেন?', 'Paid by')}><MethodPick value={method} onChange={setMethod} /></Field>
      {method !== 'CASH' && <Field label={t('ট্রানজেকশন আইডি', 'Transaction ID')} hint={t('না থাকলে খালি রাখুন', 'Leave empty if you do not have it')}><Input name="trx" maxLength={60} autoCapitalize="characters" value={trxId} onChange={(e) => setTrx(e.target.value)} /></Field>}
      <label className="flex min-h-11 items-center justify-between gap-3"><span>{t('অভিভাবককে রসিদ এসএমএস করুন', 'SMS the receipt to the guardian')}<span className="block text-sm text-muted-foreground">{s.smsOptOut ? t('এই শিক্ষার্থীর এসএমএস বন্ধ', 'SMS is off for this student') : me.smsTestMode ? t('টেস্ট মোড: পাঠানো হবে না', 'Test mode: will not be sent') : t(`খরচ প্রায় ${taka(SMS_PRICE_PAISA)}`, `Costs about ${taka(SMS_PRICE_PAISA)}`)}</span></span><Switch checked={sms} disabled={s.smsOptOut} onCheckedChange={setSms} /></label>
      <Busy busy={pay.isPending} disabled={!paisa} size="lg" className="w-full">{paisa ? t(`${taka(paisa)} জমা নিন`, `Record ${taka(paisa)}`) : t('জমা নিন', 'Record payment')}</Busy>
      <Confirm open={!!used} onClose={() => setUsed(null)} title={t('এই আইডি আগে ব্যবহার হয়েছে', 'This ID was already used')} action={t('তবুও জমা নিন', 'Record anyway')} busy={pay.isPending} onConfirm={() => pay.mutate(true)}><p>{used && t(`রসিদ ${n(used.receiptNo)}, ${used.student}। ভাই-বোনের জন্য একসাথে টাকা এলে জমা নিতে পারেন।`, `Receipt ${used.receiptNo}, ${used.student}. Continue only if one transfer paid for both.`)}</p></Confirm>
    </form>
  );
}
export default function Pay() {
  const { t } = useI18n();
  const id = useSearchParams().get('student');
  const q = useApi<Student>(id && `/students/${id}`);
  return <Page title={t('ফি জমা', 'Collect fee')} back={`/app/students/${id}`}><Load q={q}>{(s) => <Form s={s} />}</Load></Page>;
}
