'use client';
import { toBlob } from 'html-to-image';
import { CheckCircle2, Printer, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Busy, Card, Confirm, Load, methodName, Page, SmsState, studentName } from '@/components/app/bits';
import { useCentre } from '@/components/app/shell';
import { Button } from '@/components/ui/button';
import { api, saveBlob } from '@/lib/api';
import { useAction, useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Receipt } from '@/lib/types';

function View({ r, fresh }: { r: Receipt; fresh: boolean }) {
  const i = useI18n();
  const { t, n, taka, month, time } = i;
  const { owner, canWrite } = useCentre();
  const paper = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const reverse = useAction((reason: string) => api.post<Receipt>(`/fees/payments/${r.id}/reverse`, { reason }), { done: t('পেমেন্ট বাতিল হয়েছে', 'Payment reversed'), onDone: () => setAsk(false) });
  const sms = useAction(() => api.post(`/fees/payments/${r.id}/sms`));
  const share = async () => {
    setBusy(true);
    try {
      const blob = await toBlob(paper.current!, { pixelRatio: 2, backgroundColor: '#ffffff', cacheBust: false });
      if (!blob) throw new Error('no image');
      const file = new File([blob], `receipt-${r.receiptNo}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch((e: Error) => { if (e.name !== 'AbortError') throw e; });
      else saveBlob(blob, file.name);
    } catch { toast.error(t('ছবি তৈরি হয়নি। প্রিন্ট করে দেখুন।', 'Could not make the image. Try printing.')); } finally { setBusy(false); }
  };
  const Line = ({ a, b, strong }: { a: React.ReactNode; b: React.ReactNode; strong?: boolean }) => <div className={`flex justify-between gap-4 py-1 ${strong ? 'font-bold' : ''}`}><span>{a}</span><span className="tnum text-right">{b}</span></div>;
  const rev = r.kind === 'REVERSAL';
  return (
    <>
      {fresh && <p role="status" className="no-print flex items-center gap-2 text-lg font-semibold text-paid"><CheckCircle2 />{t('জমা হয়েছে', 'Payment saved')}</p>}
      {r.reversedBy && <Card className="border-due text-due">{t(`বাতিল হয়েছে, রসিদ ${n(r.reversedBy.receiptNo)}। কারণ: ${r.reversedBy.reason ?? '-'}`, `Reversed by receipt ${r.reversedBy.receiptNo}. Reason: ${r.reversedBy.reason ?? '-'}`)}</Card>}
      <div ref={paper} data-testid="receipt" className="mx-auto w-full max-w-sm rounded-md border bg-white p-5">
        <div className="border-b-2 border-cover pb-3 text-center"><p className="text-xl font-bold text-cover">{r.centre.name}</p><p className="text-sm">{r.centre.address}</p>{r.centre.phone && <p className="tnum text-sm">{n(r.centre.phone)}</p>}</div>
        <div className="border-b border-dashed py-3 text-sm"><Line strong a={rev ? t('বাতিল রসিদ', 'Reversal') : t('টাকা জমার রসিদ', 'Money receipt')} b={`${t('নং', 'No.')} ${n(r.receiptNo)}`} /><Line a={t('সময়', 'Time')} b={time(r.createdAt)} /><Line a={t('শিক্ষার্থী', 'Student')} b={`${studentName(r.student, i)} (#${n(r.student.no)})`} />{r.student.className && <Line a={t('শ্রেণি', 'Class')} b={r.student.className} />}{r.reverses && <Line a={t('যে রসিদ বাতিল', 'Reverses receipt')} b={n(r.reverses.receiptNo)} />}</div>
        <div className="border-b border-dashed py-3 text-sm">{r.lines.map((l, k) => <Line key={k} a={`${l.kind === 'OPENING' ? t('আগের বকেয়া', 'Old due') : month(l.month)}, ${l.batch}`} b={taka(l.amountPaisa)} />)}{!r.lines.length && <Line a={t('অগ্রিম', 'Advance')} b={taka(r.amountPaisa)} />}<div className="mt-1 text-lg"><Line strong a={rev ? t('ফেরত', 'Taken back') : t('মোট জমা', 'Total paid')} b={taka(r.amountPaisa)} /></div><Line a={t('মাধ্যম', 'Method')} b={`${methodName(i, r.method)}${r.trxId ? `, ${r.trxId}` : ''}`} /></div>
        <div className="pt-3 text-sm"><Line strong a={t('এখন বাকি', 'Due now')} b={taka(r.dueAfterPaisa)} />{r.advanceAfterPaisa > 0 && <Line a={t('অগ্রিম', 'Advance')} b={taka(r.advanceAfterPaisa)} />}<Line a={t('গ্রহণকারী', 'Received by')} b={r.collectedBy} /></div>
      </div>
      <div className="no-print mx-auto grid max-w-sm grid-cols-2 gap-2">
        <Busy busy={busy} onClick={share}><Share2 />{t('ছবি শেয়ার', 'Share image')}</Busy><Button variant="outline" onClick={() => window.print()}><Printer />{t('প্রিন্ট', 'Print')}</Button>
        {!rev && !r.reversedBy && <div className="col-span-2 flex min-h-11 items-center justify-between gap-2">{r.sms ? <><span>{t('রসিদ এসএমএস', 'Receipt SMS')}</span><SmsState {...r.sms} /></> : canWrite && r.student.guardianPhone && !r.student.smsOptOut && <Busy className="w-full" variant="outline" busy={sms.isPending} onClick={() => sms.mutate()}>{t('রসিদ এসএমএস করুন', 'Send receipt by SMS')} (৳{n('0.30')})</Busy>}</div>}
        <Button asChild variant="outline" className="col-span-2"><Link href="/app/dues">{t('বকেয়ার খাতায় ফিরুন', 'Back to dues')}</Link></Button>
        {owner && canWrite && !rev && !r.reversedBy && <Button variant="ghost" className="col-span-2 text-destructive" onClick={() => setAsk(true)}>{t('ভুল হয়েছে? পেমেন্ট বাতিল করুন', 'Mistake? Reverse this payment')}</Button>}
      </div>
      <Confirm open={ask} onClose={() => setAsk(false)} title={t('পেমেন্ট বাতিল করবেন?', 'Reverse this payment?')} danger reason action={t('বাতিল করুন', 'Reverse')} busy={reverse.isPending} onConfirm={(x) => reverse.mutate(x)}><p>{t(`${taka(r.amountPaisa)} আবার বাকি হবে। আগের রসিদ থাকবে, সাথে একটি বাতিল রসিদ যোগ হবে।`, `${taka(r.amountPaisa)} becomes due again. The old receipt stays, and a reversal receipt is added.`)}</p></Confirm>
    </>
  );
}
export default function ReceiptPage() {
  const { t } = useI18n();
  const p = useSearchParams();
  const q = useApi<Receipt>(`/fees/payments/${p.get('id')}`);
  return <Page title={<span className="no-print">{t('রসিদ', 'Receipt')}</span>} back={q.data ? `/app/students/${q.data.student.id}` : '/app/cash'}><Load q={q}>{(r) => <View r={r} fresh={p.get('new') === '1'} />}</Load></Page>;
}
