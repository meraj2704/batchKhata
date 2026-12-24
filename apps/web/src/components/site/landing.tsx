import { ArrowRight, Check, ChevronDown, MessageCircle, MousePointerClick, Phone } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatTaka, localPhone, SMS_PRICE_PAISA, toBnDigits, type Lang } from '@batchkhata/shared/client';
import { Logo } from '@/components/app/logo';
import { site } from '@/lib/site';
import { cn } from '@/lib/utils';
import { AttendanceDemo, DuesDemo, Pricing } from './demo';
import { ArtIcon, type Art } from './icons';

const W = 'mx-auto w-full max-w-[77.5rem] px-4 sm:px-6';
const links = (bn: boolean) => { const p = bn ? '/' : '/en'; return [[`${p}#features`, bn ? 'সুবিধা' : 'Features'], [`${p}#pricing`, bn ? 'খরচ' : 'Pricing'], [`${p}#faq`, bn ? 'প্রশ্ন' : 'Questions']] as const; };
export function SiteHeader({ lang, other }: { lang: Lang; other: string }) {
  const bn = lang === 'bn';
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-card/80 backdrop-blur-lg"><div className={cn(W, 'flex h-16 items-center justify-between gap-4 lg:grid lg:grid-cols-[1fr_auto_1fr]')}>
      <Link href={bn ? '/' : '/en'} className="justify-self-start"><Logo /></Link>
      <nav className="hidden gap-1 font-medium lg:flex">{links(bn).map(([h, x]) => <a key={h} href={h} className="flex min-h-11 items-center rounded-lg px-4 hover:bg-muted">{x}</a>)}</nav>
      <div className="flex items-center gap-1 justify-self-end font-medium"><Link className="flex min-h-11 items-center rounded-lg px-3 hover:bg-muted" href={other} hrefLang={bn ? 'en' : 'bn'}>{bn ? 'English' : 'বাংলা'}</Link><a className="flex min-h-11 items-center rounded-lg px-3 hover:bg-muted" href="/login">{bn ? 'লগইন' : 'Log in'}</a><a className="ml-1 hidden min-h-11 items-center rounded-lg brand-gradient px-5 font-semibold text-white transition-[filter] hover:brightness-110 sm:flex" href="/signup">{bn ? 'শুরু করুন' : 'Get started'}</a></div>
    </div></header>
  );
}
export function SiteFooter({ lang }: { lang: Lang }) {
  const bn = lang === 'bn', p = bn ? '' : '/en';
  const col = (title: string, items: readonly (readonly [string, string])[]) => <nav aria-label={title}><p className="font-semibold">{title}</p>{items.map(([h, x]) => <a key={h} className="flex min-h-11 items-center text-muted-foreground hover:text-foreground" href={h}>{x}</a>)}</nav>;
  return (
    <footer className="border-t"><div className={cn(W, 'grid grid-cols-2 gap-8 py-12 md:grid-cols-[2fr_1fr_1fr_1fr]')}>
      <div className="col-span-2 space-y-3 md:col-span-1"><Logo /><p className="max-w-xs text-muted-foreground">{bn ? 'বাংলাদেশের কোচিং সেন্টারের ফি, হাজিরা ও ফলাফল।' : 'Fees, attendance and results for coaching centres in Bangladesh.'}</p><p className="text-muted-foreground">SoftOnli Tech</p></div>
      {col(bn ? 'পণ্য' : 'Product', links(bn))}{col(bn ? 'অ্যাকাউন্ট' : 'Account', [['/signup', bn ? 'নতুন অ্যাকাউন্ট' : 'Sign up'], ['/login', bn ? 'লগইন' : 'Log in']])}{col(bn ? 'নিয়ম' : 'Legal', [[`${p}/privacy`, bn ? 'গোপনীয়তা নীতি' : 'Privacy policy'], [`${p}/terms`, bn ? 'শর্তাবলি' : 'Terms']])}
    </div></footer>
  );
}

export function Landing({ lang }: { lang: Lang }) {
  const bn = lang === 'bn';
  const t = (b: string, e: string) => (bn ? b : e);
  const n = (x: number) => (bn ? toBnDigits(x) : String(x));
  const taka = (p: number) => formatTaka(p, lang);
  const smsSoon = !site.smsLive;
  const Start = ({ light }: { light?: boolean }) => <a href="/signup" className={cn('group inline-flex min-h-13 items-center justify-center gap-2 rounded-lg px-7 text-lg font-bold transition-[filter,background-color]', light ? 'bg-white text-primary hover:bg-white/90' : 'brand-gradient text-white shadow-[0_14px_30px_-10px_rgb(33_80_210/0.65)] hover:brightness-110')}>{t('ফ্রি শুরু করুন', 'Start free')}<ArrowRight aria-hidden className="size-5 transition-transform group-hover:translate-x-1" /></a>;
  /** One strong line, then a quieter one that finishes the thought. */
  const H = ({ children, more, dark }: { children: ReactNode; more?: string; dark?: boolean }) => <h2 className="max-w-3xl text-[2rem] leading-[1.18] font-bold text-balance sm:text-5xl sm:leading-[1.14]">{children}{more && <span className={cn('block', dark ? 'text-[#a1aac6]' : 'text-muted-foreground')}>{more}</span>}</h2>;
  const Tile = ({ icon, title, text, soon, className, quiet = 'text-muted-foreground', children }: { icon: Art; title: string; text: string; soon?: boolean; className?: string; quiet?: string; children: ReactNode }) => (
    <article className={cn('flex flex-col justify-between gap-8 overflow-hidden rounded-2xl bg-linear-to-br p-6 sm:p-8', className)}>
      <div><div className="flex items-start justify-between gap-3"><ArtIcon name={icon} />{soon && <span className="rounded-full bg-warn-bg px-3 py-1 text-sm font-medium whitespace-nowrap text-warn">{t('শীঘ্রই আসছে', 'Coming soon')}</span>}</div><h3 className="mt-5 text-2xl leading-snug font-bold">{title}</h3><p className={cn('mt-2 max-w-lg text-lg', quiet)}>{text}</p></div>{children}
    </article>
  );
  const months = bn ? ['সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'] : ['Sep', 'Oct', 'Nov', 'Dec'];
  // 1 paid, 0 due, 2 part paid
  const grid: [string, number[]][] = [[t('ইমরান', 'Imran'), [1, 1, 0, 0]], [t('নুসরাত', 'Nusrat'), [1, 1, 1, 1]], [t('ফাহিম', 'Fahim'), [1, 1, 2, 0]], [t('সাদিয়া', 'Sadia'), [1, 1, 1, 1]], [t('নাঈম', 'Nayeem'), [1, 1, 1, 0]]];
  const cell = [['bg-due-soft text-due', t('বাকি', 'Due')], ['bg-paid-soft text-paid', t('জমা', 'Paid')], ['bg-warn-bg text-warn', t('আংশিক', 'Part')]] as const;
  const ranks: [string, number][] = [[t('নুসরাত', 'Nusrat'), 47], [t('তানভীর', 'Tanvir'), 44], [t('সাদিয়া', 'Sadia'), 41], [t('রাকিব', 'Rakib'), 36]];
  const cash: [string, number][] = [[t('রহিম (মালিক)', 'Rahim (owner)'), 650_000], [t('সুমি (অফিস)', 'Sumi (office)'), 420_000]];
  const swaps: [Art, string, string][] = [
    ['dues', t('কে বেতন দেয়নি, খাতা ঘেঁটেও নিশ্চিত হওয়া যায় না', 'You go through the khata and still are not sure who has not paid'), t('নাম, মাস ও টাকা এক তালিকায়', 'Name, month and amount in one list')],
    ['receipt', t('কে কত টাকা নিয়েছে, দিন শেষে মেলে না', 'At night nobody is sure who collected how much'), t('প্রতিটি জমার রসিদ ও আদায়কারীর নাম থাকে', 'Every payment has a receipt and a collector')],
    ['rank', t('পরীক্ষার ফল হাতে হিসাব করে মেধাতালিকা', 'Ranks are worked out by hand after each exam'), t('নম্বর দিলেই মেধাক্রম ও গড় তৈরি', 'Enter the marks, rank and average are ready')],
  ];
  const extras: [Art, string, string][] = [
    ['offline', t('ইন্টারনেট ছাড়াও হাজিরা', 'Attendance without internet'), t('লাইন ফিরলে নিজে থেকে জমা হয়।', 'It is sent when you are back online.')],
    ['sheet', t('এক্সেলে আনা-নেওয়া', 'Excel in and out'), t('শিক্ষার্থী আনুন, সব তথ্য নামান।', 'Bring students in, take all data out.')],
    ['receipt', t('রসিদ ছবি হয়ে যায়', 'Receipts as pictures'), t('ফোন থেকেই অভিভাবককে পাঠান।', 'Share one from your phone.')],
    ['history', t('পরিবর্তনের ইতিহাস', 'Change history'), t('কে কখন কী বদলেছেন, লেখা থাকে।', 'Who changed what, and when.')],
  ];
  const roles: [Art, string, string][] = [
    ['roles', t('মালিক', 'Owner'), t('সব হিসাব দেখেন। ছাড় ও বাতিল শুধু তাঁর হাতে।', 'Sees everything. Only the owner gives discounts or reverses a payment.')],
    ['cash', t('অফিস সহকারী', 'Office staff'), t('ফি জমা নেন, রসিদ দেন।', 'Collects fees and gives receipts.')],
    ['attendance', t('শিক্ষক', 'Teacher'), t('শুধু নিজের ব্যাচ দেখেন, টাকার হিসাব দেখেন না।', 'Sees only their own batches and never the money.')],
  ];
  const steps: [Art, string, string][] = [
    ['students', t('শিক্ষার্থী যোগ করুন', 'Add students'), t('এক্সেল থেকে একবারে, বা একজন একজন করে।', 'All at once from Excel, or one by one.')],
    ['invite', t('শিক্ষকদের লিংক দিন', 'Send teachers a link'), t('তাঁরা নিজের ফোন থেকেই হাজিরা নেবেন।', 'They take attendance on their own phones.')],
    ['cash', t('ফি জমা নিন', 'Collect fees'), t('বকেয়া কমবে, রসিদ তৈরি হবে।', 'The due falls and a receipt is ready.')],
  ];
  const faq = [
    [t('আমার তথ্য কতটা নিরাপদ?', 'Is my data safe?'), t('আপনার সেন্টারের তথ্য শুধু আপনি ও আপনার আমন্ত্রিত মানুষ দেখেন। শিক্ষকেরা টাকার হিসাব দেখেন না। আমরা কারও কাছে তথ্য দিই না বা বিক্রি করি না।', 'Only you and the people you invite can see your centre. Teachers never see money. We do not share or sell your data.')],
    [t('এসএমএসের খরচ কত?', 'What does SMS cost?'), t(`প্রতিটি ${taka(SMS_PRICE_PAISA)}, প্ল্যানের বাইরে আলাদা। বাংলায় ৭০ অক্ষরে একটি এসএমএস। পাঠানোর আগে মোট খরচ দেখা যায়। না পৌঁছালে টাকা ফেরত।`, `${taka(SMS_PRICE_PAISA)} each, separate from the plan. One Bangla SMS holds 70 characters. You see the total before sending, and failed messages are refunded.`) + (smsSoon ? t(' এসএমএস এখনও চালু হয়নি, শীঘ্রই হবে।', ' SMS is not live yet. It is coming soon.') : '')],
    [t('আমার তথ্য কি নামিয়ে নিতে পারব?', 'Can I take my data out?'), t('হ্যাঁ, যেকোনো সময় সব তথ্য এক্সেল ফাইলে নামাতে পারবেন। মেয়াদ শেষ হলেও পারবেন।', 'Yes. Export everything to Excel at any time, even after your plan ends.')],
    [t('বন্ধ করতে চাইলে?', 'What if I want to stop?'), t(`পরের মাসে টাকা না দিলেই হলো। মেয়াদের পর ${n(5)} দিন সময় থাকে, তারপর শুধু দেখা ও ডাউনলোড করা যায়। তথ্য ${n(90)} দিন রাখা হয়।`, `Just do not pay for the next month. You get 5 extra days, then you can still view and export. Data is kept for 90 days.`)],
    [t('শুরু করতে সাহায্য পাব?', 'Will you help me start?'), t('হ্যাঁ। এক্সেল থেকে একবারে সব শিক্ষার্থী আনা যায়। চাইলে আমরাই শিক্ষার্থীদের তালিকা তুলে দেব।', 'Yes. You can bring all students from Excel at once, or we can enter your students for you.')],
  ];
  return (
    <>
      <SiteHeader lang={lang} other={bn ? '/en' : '/'} />
      <main>
        <div className="aurora -mt-16 pt-16">
          <section className={cn(W, 'pt-12 pb-12 text-center sm:pt-20 sm:pb-16')}>
            <h1 className="mx-auto max-w-5xl text-[2.6rem] leading-[1.16] font-extrabold text-balance sm:text-7xl sm:leading-[1.12]">{t('কার বেতন বাকি,', 'See every unpaid fee')}{' '}<span className="text-brand block">{t('এক মিনিটেই জানুন', 'in one minute')}</span></h1>
            <p className="mx-auto mt-6 max-w-xl text-xl text-balance text-muted-foreground">{t('কোচিং সেন্টারের ফি, হাজিরা ও ফলাফল এক জায়গায়। ফোনেই চলে, বাংলায়।', 'Fees, attendance and results for your coaching centre, in one place. It runs on your phone.')}</p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3"><Start /><a href="#try" className="inline-flex min-h-13 items-center gap-2 rounded-lg border border-input bg-card/80 px-6 text-lg font-semibold transition-colors hover:border-primary hover:text-primary"><MousePointerClick aria-hidden className="size-5" />{t('চালিয়ে দেখুন', 'Try it here')}</a></div>
            <p className="mt-5 text-muted-foreground">{t('৩০ দিন ফ্রি, কার্ড লাগবে না', '30 days free, no card')}</p>
          </section>
          <section id="try" aria-label={t('চালিয়ে দেখুন', 'Try it')} className="scroll-mt-20 sm:px-3">
            <div className="aurora-strong relative mx-auto max-w-[96rem] overflow-hidden px-3 pt-8 pb-8 sm:rounded-[2rem] sm:px-8 sm:pt-16 sm:pb-14">
              <div aria-hidden className="grid-lines absolute inset-0" />
              <div className="relative mx-auto max-w-[68rem]">
                <div className="rounded-[1.9rem] bg-white/20 p-1.5 ring-1 ring-white/35 sm:p-2.5"><DuesDemo lang={lang} /></div>
                <ArtIcon name="attendance" className="absolute -top-10 -left-24 size-20 motion-safe:float-slow max-[1340px]:hidden" /><ArtIcon name="cash" className="absolute top-1/2 -right-26 size-22 motion-safe:float-slow [animation-delay:-3s] max-[1340px]:hidden" /><ArtIcon name="rank" className="absolute bottom-0 -left-26 size-22 motion-safe:float-slow [animation-delay:-4.5s] max-[1340px]:hidden" />
              </div>
              <p className="relative mt-6 text-center text-white">{t('এটি সত্যিই চলে। নামগুলো নমুনা।', 'This one works. The names are invented.')}</p>
            </div>
          </section>
        </div>

        <section className={cn(W, 'space-y-12 py-20 sm:py-28')}><H more={t('হিসাব এখন নিজেই মেলে।', 'Now the numbers add up by themselves.')}>{t('মাসের শেষে আর খাতা ঘাঁটা নয়।', 'No more digging through the khata.')}</H>
          <ul className="grid gap-4 lg:grid-cols-3">{swaps.map(([icon, a, b]) => <li key={a} className="flex flex-col overflow-hidden rounded-2xl border bg-card shadow-card"><p className="flex-1 p-6 text-lg text-muted-foreground sm:p-7">{a}</p><div className="flex items-center gap-4 bg-linear-to-r from-[#e8eeff] to-[#e0f6f5] p-6 sm:px-7"><ArtIcon name={icon} /><p className="text-xl leading-snug font-bold">{b}</p></div></li>)}</ul></section>

        <section id="features" className="scroll-mt-16"><div className={cn(W, 'space-y-12 pb-20 sm:pb-28')}><H more={t('আর কিছু শেখার নেই।', 'And nothing extra to learn.')}>{t('সেন্টার চালাতে যা লাগে, সবই আছে।', 'Everything a centre needs each day.')}</H>
          <div className="grid gap-4 md:grid-cols-6 lg:grid-cols-12">
            <Tile icon="dues" className="from-[#e4ebff] to-[#e3f6f7] md:col-span-6 lg:col-span-7" title={t('বকেয়ার খাতা', 'The dues list')} text={t('প্রতি মাসের ১ তারিখে সবার বেতন নিজে থেকে যোগ হয়। আংশিক, অগ্রিম, ছাড়, সব হিসাব মেলে।', 'Every student’s fee is added on the 1st of the month. Part payments, advances and discounts all add up.')}>
              <div aria-hidden className="grid grid-cols-[minmax(0,1.2fr)_repeat(4,minmax(0,1fr))] gap-1 rounded-xl bg-card p-2.5 text-[13px] shadow-card max-[360px]:text-[11px] sm:gap-2 sm:p-5 sm:text-base"><span />{months.map((m) => <span key={m} className="pb-1 text-center text-sm text-muted-foreground">{m}</span>)}{grid.map(([name, row]) => [<span key={name} className="flex items-center truncate font-semibold">{name}</span>, ...row.map((v, k) => <span key={name + k} className={cn('grid h-10 place-items-center rounded-md font-semibold', cell[v]![0])}>{cell[v]![1]}</span>)])}</div></Tile>
            <Tile icon="attendance" className="aurora-dark bg-ink text-white md:col-span-6 lg:col-span-5" quiet="text-[#c6ccde]" title={t('এক মিনিটে হাজিরা', 'Attendance in a minute')} text={t('সবাই উপস্থিত ধরা থাকে। শুধু অনুপস্থিতদের নামে চাপুন।', 'Everyone starts as present. Tap only the absent students.')}><AttendanceDemo lang={lang} /></Tile>
            <Tile icon="rank" className="from-[#fff1d9] to-[#fff9ef] md:col-span-3 lg:col-span-4" title={t('নম্বর দিলেই মেধাতালিকা', 'Marks in, ranks out')} text={t('মেধাক্রম ও গড় নিজে থেকে হয়। ফলাফলের শিট প্রিন্ট করুন।', 'Rank and average are worked out for you. Print the result sheet.')}>
              <ol aria-hidden className="tnum space-y-3">{ranks.map(([x, m], k) => <li key={x} className="grid grid-cols-[1.25rem_4.5rem_1fr_auto] items-center gap-2 font-semibold"><span className="text-muted-foreground">{n(k + 1)}</span><span className="truncate">{x}</span><span className="h-3 rounded-full bg-primary/15"><span className="block h-full rounded-full brand-gradient" style={{ width: `${m * 2}%` }} /></span><span>{n(m)}</span></li>)}</ol></Tile>
            <Tile icon="cash" className="from-[#d9f5f3] to-[#eefaf9] md:col-span-3 lg:col-span-4" title={t('দিন শেষে টাকা মেলে', 'Cash that matches at night')} text={t('কে কত নিয়েছে, আলাদা দেখা যায়। পেমেন্ট মোছা যায় না, শুধু বাতিল হয়।', 'See what each person collected. Payments cannot be deleted, only reversed.')}>
              <div aria-hidden className="tnum rounded-xl bg-card p-5 shadow-card"><p className="text-muted-foreground">{t('আজকের জমা', 'Collected today')}</p><p className="text-4xl font-extrabold">{taka(1_070_000)}</p><div className="mt-4 space-y-2 border-t pt-4">{cash.map(([x, p]) => <p key={x} className="flex justify-between gap-3"><span className="truncate">{x}</span><b>{taka(p)}</b></p>)}</div></div></Tile>
            <Tile icon="sms" className="from-[#e9e6ff] to-[#f3f3ff] md:col-span-6 lg:col-span-4" soon={smsSoon} title={t('অভিভাবককে এসএমএস', 'SMS to guardians')} text={t('অনুপস্থিতি, রসিদ, বকেয়া ও ফলাফল। পাঠানোর আগে খরচ দেখা যায়।', 'Absence, receipts, reminders and results. You see the cost before sending.')}>
              <div aria-hidden className="space-y-3"><p className="w-fit max-w-[90%] rounded-2xl rounded-bl-sm bg-card px-4 py-3 shadow-card">{t('ফাহিম ২৩ ডিসেম্বর ক্লাসে অনুপস্থিত ছিল। -আলোকিত', 'Fahim was absent from class on 23 December. -Alokito')}</p><p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm brand-gradient px-4 py-3 text-white">{t(`ইমরান-এর বেতন বাকি ${taka(300_000)}। দয়া করে দিন। -আলোকিত`, `Imran: fee due is ${taka(300_000)}. Please pay. -Alokito`)}</p></div></Tile>
          </div>
          <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{extras.map(([icon, a, b]) => <li key={a} className="flex gap-4 lg:block"><ArtIcon name={icon} className="size-12" /><div className="lg:mt-4"><p className="text-lg font-bold">{a}</p><p className="mt-1 text-muted-foreground">{b}</p></div></li>)}</ul></div></section>

        <section className="aurora-dark overflow-hidden bg-ink text-white"><div className={cn(W, 'pt-20 sm:pt-28')}>
          <H dark more={t('সবাই একই হিসাব দেখেন।', 'Everyone sees the same numbers.')}>{t('অফিসে কম্পিউটার, ক্লাসে ফোন।', 'A computer in the office, a phone in class.')}</H>
          <ul className="mt-12 grid gap-4 md:grid-cols-3">{roles.map(([icon, a, b]) => <li key={a} className="flex gap-4 rounded-2xl bg-white/8 p-5 ring-1 ring-white/12 sm:p-6"><ArtIcon name={icon} className="size-12" /><div><p className="text-xl font-bold">{a}</p><p className="mt-1 text-[#c6ccde]">{b}</p></div></li>)}</ul>
          <div className="relative mt-14 h-[27rem] sm:h-[30rem] lg:h-[36rem]">
            <div className="absolute inset-x-0 top-0 hidden overflow-hidden rounded-t-2xl md:block md:left-28 lg:left-40"><Image src={`/shots/desk-${lang}.png`} alt={t('কম্পিউটারে BatchKhata-র বকেয়া তালিকা', 'The dues list on a computer')} width={1280} height={800} sizes="(min-width: 768px) 1080px, 1px" className="w-full" /></div>
            <div className="mx-auto w-full max-w-[290px] overflow-hidden rounded-[2.2rem] border-[7px] border-[#2a3352] bg-card shadow-[0_30px_60px_rgb(0_0_0/0.5)] md:absolute md:top-16 md:left-0 md:w-60 lg:w-72"><Image src={`/shots/attendance-${lang}.png`} alt={t('ফোনে হাজিরা নেওয়া', 'Taking attendance on a phone')} width={390} height={760} sizes="290px" /></div>
          </div></div></section>

        <section className={cn(W, 'space-y-12 py-20 sm:py-28')}><H more={t('পুরোনো বকেয়াও সাথে আনা যায়।', 'Bring your old dues along too.')}>{t('আজই শুরু করা যায়।', 'You can start today.')}</H>
          <ol className="grid gap-4 md:grid-cols-3">{steps.map(([icon, a, b], k) => <li key={a} className="rounded-2xl border bg-card p-6 shadow-card sm:p-7"><div className="flex items-start justify-between"><ArtIcon name={icon} className="size-16" /><span className="tnum text-brand text-5xl leading-none font-extrabold">{n(k + 1)}</span></div><p className="mt-6 text-2xl font-bold">{a}</p><p className="mt-1 text-lg text-muted-foreground">{b}</p></li>)}</ol></section>

        <section id="pricing" className="scroll-mt-16 bg-linear-to-b from-background to-card"><div className={cn(W, 'space-y-10 py-20 sm:py-28')}><H more={t('সব প্ল্যানে সব সুবিধা।', 'Every plan has every feature.')}>{t('শিক্ষার্থী যত, খরচ তত।', 'Pay by the size of your centre.')}</H><Pricing lang={lang} />
          <ul className="flex flex-wrap gap-x-8 gap-y-3 text-lg">{[t('কোনো সেটআপ খরচ নেই', 'No setup fee'), t('যতজন খুশি শিক্ষক যোগ করুন', 'Add as many teachers as you like'), t(`এসএমএস আলাদা, প্রতিটি ${taka(SMS_PRICE_PAISA)}`, `SMS is separate, ${taka(SMS_PRICE_PAISA)} each`)].map((x) => <li key={x} className="flex items-center gap-2"><Check className="size-5 shrink-0 text-paid" />{x}</li>)}</ul></div></section>

        <section id="faq" className="scroll-mt-16 border-t"><div className={cn(W, 'grid gap-10 py-20 sm:py-28 lg:grid-cols-[1fr_1.7fr]')}><H>{t('যা জানতে চান', 'Questions')}</H><div className="border-t">{faq.map(([q, a]) => <details key={q} className="group border-b"><summary className="flex min-h-18 cursor-pointer list-none items-center justify-between gap-4 text-xl font-semibold hover:text-primary [&::-webkit-details-marker]:hidden">{q}<ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" /></summary><p className="max-w-2xl pb-6 text-lg text-muted-foreground">{a}</p></details>)}</div></div></section>

        <section className="pb-3 sm:px-3"><div className="mx-auto max-w-[96rem] aurora-strong relative overflow-hidden px-4 py-20 text-center text-white sm:rounded-[2rem] sm:py-28"><div aria-hidden className="grid-lines absolute inset-0" /><div className="relative"><div aria-hidden className="mb-8 flex items-end justify-center gap-4"><ArtIcon name="attendance" /><ArtIcon name="dues" className="size-20" /><ArtIcon name="cash" /></div><h2 className="mx-auto max-w-3xl text-[2.4rem] leading-[1.15] font-extrabold text-balance sm:text-6xl">{t('এই মাসের খাতাটা এখানেই খুলুন', 'Open this month’s khata here')}</h2><div className="mt-9 flex flex-wrap items-center justify-center gap-4"><Start light />{site.whatsapp && <a className="inline-flex min-h-13 items-center gap-2 rounded-lg border border-white/60 px-6 text-lg font-semibold hover:bg-white/10" href={`https://wa.me/${site.whatsapp}`}><MessageCircle className="size-5" />WhatsApp</a>}{site.phone && <a className="inline-flex min-h-13 items-center gap-2 px-2 text-lg" href={`tel:+${site.phone}`}><Phone className="size-5" />{bn ? toBnDigits(localPhone(site.phone)) : localPhone(site.phone)}</a>}</div><p className="mt-5">{t('৩০ দিন ফ্রি, কার্ড লাগবে না', '30 days free, no card')}</p></div></div></section>
      </main>
      <SiteFooter lang={lang} />
    </>
  );
}
