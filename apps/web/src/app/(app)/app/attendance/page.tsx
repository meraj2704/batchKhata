'use client';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, ChartColumn, Check, ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { addDays, dhakaDate, type ErrorCode } from '@batchkhata/shared/client';
import { Busy, Card, Empty, Load, Page, studentName } from '@/components/app/bits';
import { useCentre } from '@/components/app/shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError, errorText } from '@/lib/api';
import { useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import { dropPending, flush, putPending, send, usePending, type Pending } from '@/lib/offline';
import type { AttendanceBatch, AttendanceDay } from '@/lib/types';
import { cn } from '@/lib/utils';

function Sheet({ day, b, back }: { day: AttendanceDay; b: AttendanceBatch; back: () => void }) {
  const i = useI18n();
  const { t, n, taka, date, lang } = i;
  const { me, centre, teacher } = useCentre();
  const qc = useQueryClient();
  const key = `${me.user.id}:${b.id}:${day.date}`;
  const waiting = usePending().find((p) => p.key === key);
  const [absent, setAbsent] = useState(() => new Set(waiting?.absentIds ?? b.session?.absentIds ?? []));
  const [busy, setBusy] = useState(false);
  const toggle = (id: string) => setAbsent((a) => { const x = new Set(a); if (!x.delete(id)) x.add(id); return x; });
  const confirm = async () => {
    setBusy(true);
    const p: Pending = { key, userId: me.user.id, centreId: centre.id, batchId: b.id, batch: b.name, date: day.date, absentIds: [...absent], markedAt: new Date().toISOString() };
    try {
      const r = await send(p);
      dropPending(key);
      toast.success(t(`হাজিরা জমা হয়েছে, অনুপস্থিত ${n(r.absent)}`, `Attendance saved, ${r.absent} absent`));
      if (r.smsNoBalance) toast.warning(t(`ব্যালেন্স না থাকায় ${n(r.smsNoBalance)}টি এসএমএস যায়নি`, `${r.smsNoBalance} SMS not sent: no balance`));
      await qc.invalidateQueries();
      back();
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'OFFLINE' || e.status >= 500)) { putPending(p); toast.info(t('ফোনে সেভ আছে। ইন্টারনেট এলে নিজে থেকে জমা হবে।', 'Saved on this phone. It is sent when the internet is back.')); back(); }
      else toast.error(errorText(e, lang));
    } finally { setBusy(false); }
  };
  const count = b.students.filter((s) => absent.has(s.id)).length;
  return (
    <Page title={b.name} action={<Button variant="outline" onClick={back}>{t('ফিরে যান', 'Back')}</Button>} className="pb-44 md:pb-32">
      <p className="-mt-2 text-muted-foreground">{date(day.date)}{t('।', '.')} {t('সবাই উপস্থিত ধরা আছে। শুধু অনুপস্থিতদের নামে চাপুন।', 'Everyone starts as present. Tap only the absent students.')}</p>
      {b.session && <p className="text-sm text-muted-foreground">{t(`${b.session.confirmedBy} জমা দিয়েছেন, ${i.time(b.session.confirmedAt)}`, `Saved by ${b.session.confirmedBy}, ${i.time(b.session.confirmedAt)}`)}</p>}
      {!b.students.length ? <Empty>{t('এই ব্যাচে শিক্ষার্থী নেই।', 'No students in this batch.')}</Empty> : (
        <ul className="khata">{b.students.map((s) => { const a = absent.has(s.id); return (
          <li key={s.id}><button type="button" aria-pressed={a} onClick={() => toggle(s.id)} className={cn('flex min-h-14 w-full touch-manipulation items-center gap-3 pr-3 text-left', a && 'bg-due/10')}><span className="tnum w-11 shrink-0 text-center text-sm text-muted-foreground">{n(s.no)}</span><span className={cn('min-w-0 flex-1 truncate font-medium', a && 'text-due')}>{studentName(s, i)}</span><span className={cn('flex items-center gap-1 text-sm font-semibold', a ? 'text-due' : 'text-paid')}>{a ? <><X className="size-5" />{t('অনুপস্থিত', 'Absent')}</> : <Check className="size-5" aria-label={t('উপস্থিত', 'Present')} />}</span></button></li>); })}</ul>
      )}
      <div className="fixed inset-x-0 bottom-14 z-30 border-t bg-card/90 p-3 backdrop-blur md:bottom-0 md:left-60"><div className="mx-auto max-w-7xl lg:px-3"><div className="max-w-3xl space-y-1">
        <Busy busy={busy} size="lg" className="w-full" disabled={!b.students.length} onClick={confirm}>{count ? t(`${n(count)} জন অনুপস্থিত, নিশ্চিত করুন`, `Confirm, ${count} absent`) : t('সবাই উপস্থিত, নিশ্চিত করুন', 'Confirm, all present')}</Busy>
        {day.smsOn && count > 0 && <p className="text-center text-sm text-muted-foreground">{me.smsTestMode ? t('টেস্ট মোড: এসএমএস পাঠানো হবে না', 'Test mode: SMS will not be sent') : teacher ? t('অভিভাবকেরা এসএমএস পাবেন', 'Guardians will get an SMS') : t(`অভিভাবকেরা এসএমএস পাবেন, খরচ প্রায় ${taka(count * day.pricePaisa)}`, `Guardians will get an SMS, about ${taka(count * day.pricePaisa)}`)}</p>}
      </div></div></div>
    </Page>
  );
}
function Problems() {
  const { t, date, lang } = useI18n();
  const { me, centre } = useCentre();
  const qc = useQueryClient();
  const list = usePending().filter((p) => p.problem && p.userId === me.user.id && p.centreId === centre.id);
  return <>{list.map((p) => (
    <Card key={p.key} className="space-y-3 border-due"><p><b>{p.batch}, {date(p.date)}</b>: {errorText(new ApiError(p.problem as ErrorCode, 409), lang)} {p.problem === 'STALE' && t('কোনটি রাখবেন?', 'Which one do you want to keep?')}</p>
      <div className="flex gap-2">{p.problem === 'STALE' && <Button onClick={async () => { putPending({ ...p, problem: undefined, force: true }); await flush(me.user.id, centre.id); await qc.invalidateQueries(); }}>{t('আমারটি রাখুন', 'Keep mine')}</Button>}<Button variant="outline" onClick={() => dropPending(p.key)}>{p.problem === 'STALE' ? t('ওদেরটি রাখুন', 'Keep theirs') : t('বাদ দিন', 'Discard')}</Button></div></Card>
  ))}</>;
}
export default function Attendance() {
  const { t, n } = useI18n();
  const { me, canWrite, teacher } = useCentre();
  const today = dhakaDate(new Date());
  const [date, setDate] = useState(today);
  const [open, setOpen] = useState<string | null>(null);
  const q = useApi<AttendanceDay>(date === today ? '/attendance/day' : `/attendance/day?date=${date}`);
  const pending = usePending();
  // A copy kept from yesterday must not be saved as today.
  const day = q.data && date === today && q.data.date !== today ? { ...q.data, date: today, batches: q.data.batches.map((b) => ({ ...b, session: null })) } : q.data;
  const b = day?.batches.find((x) => x.id === open);
  if (day && b) return <Sheet key={`${b.id}${day.date}`} day={day} b={b} back={() => setOpen(null)} />;
  return (
    <Page wide title={t('হাজিরা', 'Attendance')} action={<Button asChild variant="outline"><Link href="/app/attendance/report"><ChartColumn />{t('মাসের হিসাব', 'Monthly report')}</Link></Button>}>
      <Problems />
      <Input type="date" className="md:max-w-xs" aria-label={t('তারিখ', 'Date')} min={addDays(today, -7)} max={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      <Load q={{ ...q, data: day }}>{(d) => !d.batches.length ? <Empty action={!teacher && <Button asChild><Link href="/app/batches">{t('ব্যাচ যোগ করুন', 'Add a batch')}</Link></Button>}>{t('কোনো ব্যাচ নেই।', 'No batches.')}</Empty> : (
        <ul className="max-lg:khata lg:grid lg:grid-cols-2 lg:gap-4 xl:grid-cols-3">{[...d.batches].sort((x, y) => Number(y.scheduled) - Number(x.scheduled)).map((x) => {
          const wait = pending.some((p) => p.key === `${me.user.id}:${x.id}:${d.date}`);
          return <li key={x.id}><button type="button" disabled={!canWrite} onClick={() => setOpen(x.id)} className="flex min-h-16 w-full items-center gap-3 px-4 text-left max-lg:hover:bg-muted/60 lg:surface lg:p-4 lg:transition-shadow lg:hover:shadow-lift"><span className={cn('grid size-10 shrink-0 place-items-center rounded-md', x.session ? 'bg-paid-soft text-paid' : x.scheduled ? 'bg-primary-soft text-primary' : 'bg-muted text-muted-foreground')}><CalendarCheck className="size-5" /></span><span className="min-w-0 flex-1 py-2"><span className="block font-semibold">{x.name}</span><span className="block text-sm text-muted-foreground">{t(`${n(x.students.length)} জন`, `${x.students.length} students`)}{!x.scheduled && ` · ${t('আজ ক্লাসের দিন নয়', 'No class this day')}`}</span></span><span className={cn('text-sm font-semibold', wait ? 'text-warn' : x.session ? 'text-paid' : 'text-muted-foreground')}>{wait ? t('জমার অপেক্ষায়', 'Waiting to send') : x.session ? t(`হয়েছে, অনুপস্থিত ${n(x.session.absentIds.length)}`, `Done, ${x.session.absentIds.length} absent`) : t('বাকি', 'Not taken')}</span><ChevronRight className="size-4 text-muted-foreground" /></button></li>;
        })}</ul>
      )}</Load>
    </Page>
  );
}
