'use client';
import { useState } from 'react';
import { smsParts, SMS_TYPES, TEMPLATE_VARS, unknownVars, type SmsType, type TemplateType } from '@batchkhata/shared/client';
import { Busy, Card, Empty, Field, Load, Page, Section, Select, SmsState } from '@/components/app/bits';
import { PayInfo } from '@/components/app/pay-info';
import { useCentre } from '@/components/app/shell';
import { SmsSend } from '@/components/app/sms-send';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { useAction, useApi, useBatches } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { SmsRow, SmsStatus, SmsSummary } from '@/lib/types';
import { cn, uuid } from '@/lib/utils';

function useTypeName() { const { t } = useI18n(); return (x: SmsType) => ({ ABSENCE: t('অনুপস্থিতি', 'Absence'), RECEIPT: t('রসিদ', 'Receipt'), REMINDER: t('বকেয়া মনে করানো', 'Fee reminder'), RESULT: t('ফলাফল', 'Result'), NOTICE: t('নোটিশ', 'Notice') })[x]; }
function Counter({ text, price }: { text: string; price: number }) {
  const { t, n, taka } = useI18n();
  const p = smsParts(text);
  return <span className="tnum">{t(`${n(p.length)} অক্ষর, ${n(p.parts)}টি এসএমএস, প্রতি জনে ${taka(p.parts * price)}`, `${p.length} characters, ${p.parts} SMS, ${taka(p.parts * price)} per guardian`)}</span>;
}
function Notice({ price }: { price: number }) {
  const { t } = useI18n();
  const batches = useBatches();
  const [batchId, setBatch] = useState('');
  const [text, setText] = useState('');
  const [key, setKey] = useState(() => uuid());
  return (
    <Card className="space-y-4">
      <Field label={t('কাদের পাঠাবেন?', 'Send to')}><Select name="batch" value={batchId} onChange={(e) => setBatch(e.target.value)}><option value="">{t('সব অভিভাবক', 'All guardians')}</option>{batches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
      <Field label={t('নোটিশ', 'Notice')} hint={<Counter text={text} price={price} />}><Textarea name="notice" rows={4} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('যেমন: আগামীকাল কোচিং বন্ধ থাকবে।', 'Example: The centre is closed tomorrow.')} /></Field>
      <SmsSend path="/sms/notices" disabled={!text.trim()} body={() => ({ batchId: batchId || null, text: text.trim(), key })} label={t('খরচ দেখুন ও পাঠান', 'See cost and send')} onSent={() => { setText(''); setKey(uuid()); }} />
    </Card>
  );
}
function History() {
  const { t, n, taka, time } = useI18n();
  const { canWrite } = useCentre();
  const name = useTypeName();
  const [f, set] = useState({ type: '', status: '', page: 1 });
  const q = useApi<{ total: number; rows: SmsRow[] }>(`/sms/messages?${new URLSearchParams(Object.entries(f).filter(([, v]) => v).map(([k, v]) => [k, String(v)]))}`);
  const again = useAction((id: string) => api.post(`/sms/messages/${id}/resend`), { done: t('আবার পাঠানো হচ্ছে', 'Sending again') });
  const states: [SmsStatus, string][] = [['QUEUED', t('অপেক্ষায়', 'Waiting')], ['DELIVERED', t('পৌঁছেছে', 'Delivered')], ['SENT', t('পাঠানো হয়েছে', 'Sent')], ['FAILED', t('ব্যর্থ', 'Failed')], ['NO_BALANCE', t('ব্যালেন্স নেই', 'No balance')], ['CANCELLED', t('বাতিল', 'Cancelled')]];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2"><Select aria-label={t('ধরন', 'Type')} value={f.type} onChange={(e) => set({ ...f, type: e.target.value, page: 1 })}><option value="">{t('সব ধরন', 'All types')}</option>{SMS_TYPES.map((x) => <option key={x} value={x}>{name(x)}</option>)}</Select><Select aria-label={t('অবস্থা', 'Status')} value={f.status} onChange={(e) => set({ ...f, status: e.target.value, page: 1 })}><option value="">{t('সব অবস্থা', 'All statuses')}</option>{states.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></div>
      <Load q={q}>{(d) => !d.rows.length ? <Empty>{t('কোনো এসএমএস নেই।', 'No SMS here.')}</Empty> : (
        <><ul className="khata">{d.rows.map((m) => <li key={m.id} className="space-y-1 p-4"><div className="flex flex-wrap justify-between gap-x-3 text-sm"><span className="tnum font-semibold">{m.recipient ? n(m.recipient) : t('মুছে ফেলা', 'Erased')} · {name(m.type)}</span><SmsState status={m.status} testMode={m.testMode} /></div><p className="break-words whitespace-pre-wrap">{m.text}</p><div className="tnum flex min-h-6 flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground"><span>{time(m.createdAt)} · {n(m.parts)} SMS · {taka(m.costPaisa)}{m.sendAt && Date.parse(m.sendAt) > Date.now() && ` · ${t('যাবে', 'goes at')} ${time(m.sendAt)}`}</span>{canWrite && m.recipient && (m.status === 'FAILED' || m.status === 'NO_BALANCE') && <Button size="sm" variant="outline" onClick={() => again.mutate(m.id)}>{t('আবার পাঠান', 'Send again')}</Button>}</div></li>)}</ul>
          {d.total > 50 && <div className="flex items-center justify-between"><Button variant="outline" disabled={f.page === 1} onClick={() => set({ ...f, page: f.page - 1 })}>{t('আগের', 'Newer')}</Button><span className="tnum">{n(f.page)}/{n(Math.ceil(d.total / 50))}</span><Button variant="outline" disabled={f.page * 50 >= d.total} onClick={() => set({ ...f, page: f.page + 1 })}>{t('পরের', 'Older')}</Button></div>}</>
      )}</Load>
    </div>
  );
}
function Template({ x, smsName, price }: { x: SmsSummary['templates'][number]; smsName: string; price: number }) {
  const { t } = useI18n();
  const { owner, canWrite } = useCentre();
  const name = useTypeName();
  const [text, setText] = useState(x.text);
  const save = useAction((v: string | null) => api.put('/sms/templates', { type: x.type, text: v }), { done: t('সেভ হয়েছে', 'Saved'), onDone: (_, v) => { if (v === null) setText(x.default); } });
  const sample: Record<string, string> = { student: 'আরিফ হোসেন', date: '২৩ ডিসেম্বর', batch: 'এসএসসি গণিত', centre: smsName, amount: '১,৫০০', receipt: '১২৫', due: '৫০০', exam: 'মডেল টেস্ট', marks: '৪২', full: '৫০', rank: '৩' };
  const filled = text.replace(/\{(\w+)\}/g, (_, k: string) => sample[k] ?? '');
  const bad = unknownVars(x.type, text);
  return (
    <Card className="space-y-3"><Field label={name(x.type)} hint={<Counter text={filled} price={price} />} error={bad.length ? t(`এই ঘরটি নেই: ${bad.join(', ')}`, `Unknown field: ${bad.join(', ')}`) : undefined}><Textarea rows={2} maxLength={500} disabled={!owner || !canWrite} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <p className="text-sm text-muted-foreground">{t('ব্যবহার করা যাবে: ', 'You can use: ')}{TEMPLATE_VARS[x.type as TemplateType].map((v) => `{${v}}`).join(' ')}</p>
      {owner && canWrite && <div className="flex gap-2"><Busy size="sm" busy={save.isPending} disabled={!text.trim() || text === x.text || bad.length > 0} onClick={() => save.mutate(text)}>{t('সেভ করুন', 'Save')}</Busy>{x.custom && <Button size="sm" variant="outline" onClick={() => save.mutate(null)}>{t('আগের লেখায় ফিরুন', 'Back to default')}</Button>}</div>}</Card>
  );
}
export default function Messages() {
  const { t, n, taka, date } = useI18n();
  const { canWrite } = useCentre();
  const q = useApi<SmsSummary>('/sms/summary');
  const [tab, setTab] = useState<'notice' | 'history' | 'templates' | 'balance'>(canWrite ? 'notice' : 'history');
  return (
    <Page wide title={t('এসএমএস', 'SMS')} sub={t('নোটিশ পাঠান, কী গেছে দেখুন, লেখা বদলান', 'Send a notice, see what went out, change the texts')}>
      <Load q={q}>{(s) => (
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem] lg:gap-5">
          <Card className="flex items-center justify-between gap-3 lg:order-2 lg:sticky lg:top-22 lg:flex-col lg:items-stretch lg:p-5"><div><p className="text-muted-foreground">{t('ব্যালেন্স', 'Balance')}</p><p className={cn('tnum text-3xl font-bold', s.balancePaisa < s.lowBalancePaisa && 'text-due')}>{taka(s.balancePaisa)}</p></div><p className="text-sm text-muted-foreground max-lg:text-right">{t(`প্রায় ${n(Math.floor(s.balancePaisa / s.pricePaisa))}টি এসএমএস`, `About ${Math.floor(s.balancePaisa / s.pricePaisa)} SMS`)}<br />{t(`প্রতিটি ${taka(s.pricePaisa)}`, `${taka(s.pricePaisa)} each`)}</p></Card>
          <div className="min-w-0 space-y-4"><div role="tablist" className="grid grid-cols-4 gap-1 rounded-md bg-secondary p-1">{([['notice', t('নোটিশ', 'Notice')], ['history', t('পাঠানো', 'History')], ['templates', t('লেখা', 'Texts')], ['balance', t('টপ-আপ', 'Top-up')]] as const).map(([k, v]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('min-h-10 rounded-sm text-sm font-medium', tab === k && 'bg-card shadow-card')}>{v}</button>)}</div>
          {tab === 'notice' && (canWrite ? <Notice price={s.pricePaisa} /> : <Empty>{t('মেয়াদ শেষ, নোটিশ পাঠানো যাবে না।', 'Your plan has ended, so notices are off.')}</Empty>)}
          {tab === 'history' && <History />}
          {tab === 'templates' && <div className="space-y-3">{s.templates.map((x) => <Template key={x.type} x={x} smsName={s.smsName} price={s.pricePaisa} />)}</div>}
          {tab === 'balance' && <div className="space-y-4"><PayInfo what={t('এসএমএস টপ-আপ', 'SMS top-up')} /><Section title={t('আগের টপ-আপ', 'Past top-ups')}>{!s.topups.length ? <Empty>{t('এখনও টপ-আপ হয়নি।', 'No top-ups yet.')}</Empty> : <ul className="khata">{s.topups.map((l) => <li key={l.id} className="tnum flex min-h-12 items-center justify-between gap-3 px-4"><span>{date(l.createdAt.slice(0, 10))}<span className="ml-2 text-sm text-muted-foreground">{l.reason === 'TRIAL' ? t('ট্রায়ালের উপহার', 'Trial credit') : l.note}</span></span><b>{taka(l.amountPaisa)}</b></li>)}</ul>}</Section></div>}</div>
        </div>
      )}</Load>
    </Page>
  );
}
