'use client';
import { Banknote, BookOpen, CalendarCheck, Check, ClipboardList, House, MessageSquare, RotateCcw, Users, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { formatTaka, PLAN_KEYS, PLANS, planFor, toBnDigits, type Lang } from '@batchkhata/shared/client';
import { Mark } from '@/components/app/logo';
import { cn } from '@/lib/utils';

/** Invented students, the same idea as the sample data inside the app. */
const PEOPLE = [
  { n: ['ইমরান কবির', 'Imran Kabir'], months: 2, p: 300_000, c: 'bg-[#dff5e8] text-[#11603f]' },
  { n: ['ফাহিম রহমান', 'Fahim Rahman'], months: 2, p: 225_000, c: 'bg-[#e0f0fb] text-[#0f5277]' },
  { n: ['জান্নাতুল ফেরদৌস', 'Jannatul Ferdous'], months: 1, p: 180_000, c: 'bg-[#ffeedd] text-[#8a4a08]' },
  { n: ['নাঈম ইসলাম', 'Nayeem Islam'], months: 1, p: 150_000, c: 'bg-[#fde7ef] text-[#8d2350]' },
];
/** The same menu icons as the real app, for the look of the window. */
const RAIL = [House, BookOpen, CalendarCheck, Users, ClipboardList, Banknote, MessageSquare];
const LAST = { n: ['সাদিয়া ইসলাম', 'Sadia Islam'], months: 1, p: 120_000 };
const BEFORE = 1_845_000;
const FIRST_RECEIPT = 124;
const use = (lang: Lang) => {
  const i = lang === 'bn' ? 0 : 1;
  return { i, t: (b: string, e: string) => (i ? e : b), n: (x: number) => (i ? String(x) : toBnDigits(x)), taka: (p: number) => formatTaka(p, lang) };
};

/** The heart of the app, working on the page: collect a fee, the due falls, a receipt appears. */
export function DuesDemo({ lang }: { lang: Lang }) {
  const { i, t, n, taka } = use(lang);
  const [paid, setPaid] = useState<number[]>([]);
  const left = PEOPLE.filter((_, k) => !paid.includes(k));
  const due = left.reduce((s, x) => s + x.p, 0);
  const got = BEFORE + paid.reduce((s, k) => s + PEOPLE[k]!.p, 0);
  const last = paid.length ? PEOPLE[paid.at(-1)!]! : LAST;
  const no = FIRST_RECEIPT + paid.length;
  const months = (m: number) => (m === 2 ? t('নভেম্বর, ডিসেম্বর', 'November, December') : t('ডিসেম্বর', 'December'));
  return (
    <div className="grid overflow-hidden rounded-2xl bg-card text-left shadow-[0_30px_80px_-20px_rgb(8_18_66/0.55)] lg:grid-cols-[4.5rem_1fr_20rem]" data-testid="demo">
      <div aria-hidden className="flex flex-col items-center gap-1.5 border-r py-5 max-lg:hidden"><Mark className="mb-3 size-8" />{RAIL.map((I, k) => <span key={k} className={cn('grid size-11 place-items-center rounded-lg', k === 1 ? 'bg-primary-soft text-primary' : 'text-muted-foreground')}><I className="size-5" /></span>)}</div>
      <div className="min-w-0 p-4 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div aria-live="polite"><p className="text-muted-foreground">{left.length ? t(`${n(left.length)} জনের কাছে বাকি`, `${left.length} students owe`) : t('সবার বেতন জমা', 'Everyone has paid')}</p><p data-testid="demo-due" className={cn('tnum text-5xl leading-tight font-extrabold', due ? 'text-due' : 'text-paid')}>{taka(due)}</p></div>
          <div className="w-full sm:w-56"><p className="tnum flex justify-between text-sm"><span className="text-muted-foreground">{t('এ মাসে আদায়', 'Collected')}</span><b>{taka(got)}</b></p><div className="mt-2 h-2.5 overflow-hidden rounded-full bg-due/20"><div className="h-full rounded-full bg-linear-to-r from-[#0f8f7e] to-paid transition-[width] duration-500" style={{ width: `${(got / (got + due)) * 100}%` }} /></div></div>
        </div>
        <ul className="mt-5 divide-y border-t">
          {PEOPLE.map((x, k) => { const done = paid.includes(k); return (
            <li key={x.n[1]} className="flex min-h-17 items-center gap-3">
              <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full font-bold max-sm:hidden', x.c)}>{x.n[i]![0]}</span>
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{x.n[i]}</span><span className="block truncate text-sm text-muted-foreground">{months(x.months)}</span></span>
              <span className={cn('tnum font-bold', done ? 'text-muted-foreground line-through' : 'text-due')}>{taka(x.p)}</span>
              {done ? <span className="flex h-11 w-21 items-center justify-center gap-1 font-semibold text-paid"><Check className="size-5" />{t('জমা', 'Paid')}</span>
                : <button type="button" onClick={() => setPaid([...paid, k])} aria-label={t(`${x.n[0]}-এর ফি জমা নিন`, `Collect fee from ${x.n[1]}`)} className="h-11 w-21 rounded-lg bg-primary font-semibold text-white transition-colors hover:bg-primary/85">{t('জমা নিন', 'Collect')}</button>}
            </li>); })}
        </ul>
      </div>
      <div className="flex flex-col justify-center gap-4 border-t bg-background p-4 sm:p-7 lg:border-t-0 lg:border-l">
        <div key={no} data-testid="demo-receipt" className="tnum mx-auto w-full max-w-72 rounded-lg bg-card p-5 text-sm shadow-lift motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-4 motion-safe:duration-500">
          <p className="text-center text-lg font-bold">{t('আলোকিত কোচিং', 'Alokito Coaching')}</p><p className="text-center text-muted-foreground">{t('টাকা জমার রসিদ', 'Money receipt')}</p>
          <dl className="mt-3 space-y-1.5 border-y border-dashed py-3">{[[t('রসিদ নং', 'Receipt no.'), n(no)], [t('শিক্ষার্থী', 'Student'), last.n[i]!], [t('মাস', 'Month'), months(last.months)]].map(([a, b]) => <div key={a} className="flex justify-between gap-3"><dt className="text-muted-foreground">{a}</dt><dd className="text-right font-medium">{b}</dd></div>)}</dl>
          <p className="mt-3 flex items-baseline justify-between"><span className="font-semibold">{t('মোট জমা', 'Total paid')}</span><b className="text-2xl">{taka(last.p)}</b></p>
        </div>
        {paid.length ? <button type="button" onClick={() => setPaid([])} className="mx-auto flex h-11 items-center gap-2 rounded-lg px-4 font-medium text-primary hover:bg-primary-soft"><RotateCcw className="size-4" />{t('আবার শুরু থেকে', 'Start over')}</button>
          : <p className="mx-auto max-w-60 text-center text-muted-foreground">{t('“জমা নিন” চাপুন। বকেয়া কমবে, রসিদ বদলাবে।', 'Press Collect. The due falls and the receipt changes.')}</p>}
      </div>
    </div>
  );
}

export function AttendanceDemo({ lang }: { lang: Lang }) {
  const { i, t, n } = use(lang);
  const [away, setAway] = useState<number[]>([1]);
  const all = [...PEOPLE.map((x) => x.n), LAST.n];
  return (
    <div>
      <ul className="space-y-2">{all.map((x, k) => { const a = away.includes(k); return <li key={x[1]}><button type="button" aria-pressed={a} onClick={() => setAway(a ? away.filter((y) => y !== k) : [...away, k])} className={cn('flex h-12 w-full items-center justify-between gap-3 rounded-lg px-4 text-left font-medium transition-colors', a ? 'bg-[#ff8d95] text-[#3d060b]' : 'bg-white/10 text-white hover:bg-white/15')}><span className="truncate">{x[i]}</span>{a ? <span className="font-semibold">{t('অনুপস্থিত', 'Absent')}</span> : <Check className="size-5 text-[#7be0b0]" aria-label={t('উপস্থিত', 'Present')} />}</button></li>; })}</ul>
      <p aria-live="polite" className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[#c6ccde]"><span>{t(`${n(all.length - away.length)} জন উপস্থিত, ${n(away.length)} জন অনুপস্থিত`, `${all.length - away.length} present, ${away.length} absent`)}</span><span className="flex items-center gap-1.5"><WifiOff className="size-4" />{t('অফলাইনেও চলে', 'Works offline')}</span></p>
    </div>
  );
}

/** Slide to the number of students, the right plan lights up. */
export function Pricing({ lang }: { lang: Lang }) {
  const { i, t, n, taka } = use(lang);
  const [count, setCount] = useState(180);
  const mine = planFor(count);
  return (
    <div className="space-y-8">
      <div className="max-w-xl"><label htmlFor="students" className="flex items-baseline justify-between gap-4 text-lg"><span>{t('আপনার শিক্ষার্থী কতজন?', 'How many students do you have?')}</span><output htmlFor="students" className="tnum text-3xl font-extrabold">{n(count)}</output></label>
        <input id="students" type="range" min={20} max={PLANS.PLUS.limit} step={10} value={count} onChange={(e) => setCount(Number(e.target.value))} className="mt-2 h-11 w-full cursor-pointer accent-primary" /></div>
      <div className="grid gap-4 md:grid-cols-3">{PLAN_KEYS.map((k) => { const p = PLANS[k], on = k === mine; return (
        <div key={k} data-on={on} className={cn('flex flex-col rounded-2xl p-6 transition-colors duration-300 lg:p-8', on ? 'brand-gradient text-white shadow-[0_24px_50px_-18px_rgb(33_80_210/0.6)]' : 'border bg-card')}>
          <div className="flex min-h-8 items-center justify-between gap-3"><h3 className="text-xl font-bold">{p.name[i]}</h3>{on && <span className="rounded-full bg-white px-3 py-1 text-sm font-semibold text-primary">{t('আপনার জন্য', 'Fits you')}</span>}</div>
          <p className={on ? 'text-white' : 'text-muted-foreground'}>{t(`${n(p.limit)} জন শিক্ষার্থী পর্যন্ত`, `Up to ${p.limit} students`)}</p>
          <p className="tnum mt-8 text-5xl font-extrabold">{taka(p.monthly)}<span className={cn('text-base font-medium', on ? 'text-white' : 'text-muted-foreground')}>/{t('মাস', 'month')}</span></p>
          <p className={cn('tnum mt-2', on ? 'text-white' : 'text-muted-foreground')}>{t(`বছরে ${taka(p.yearly)}, ২ মাস ফ্রি`, `${taka(p.yearly)} a year, 2 months free`)}</p>
          <a href="/signup" className={cn('mt-8 flex min-h-12 items-center justify-center rounded-lg font-bold transition-colors', on ? 'bg-white text-primary hover:bg-white/90' : 'border border-input bg-card hover:border-primary hover:text-primary')}>{t('ফ্রি শুরু করুন', 'Start free')}</a>
        </div>); })}</div>
    </div>
  );
}
