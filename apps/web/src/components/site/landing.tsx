import { Check, ChevronDown, MessageCircle, NotebookText, PenLine, Phone, UserX, type LucideIcon } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatTaka, localPhone, PLAN_KEYS, PLANS, SMS_PRICE_PAISA, toBnDigits, type Lang } from '@batchkhata/shared/client';
import { Logo } from '@/components/app/logo';
import { site } from '@/lib/site';
import { cn } from '@/lib/utils';

const W = 'mx-auto w-full max-w-6xl px-4 lg:px-6';
export function SiteHeader({ lang, other }: { lang: Lang; other: string }) {
  const bn = lang === 'bn';
  return <header className="sticky top-0 z-40 border-b border-transparent bg-card/85 backdrop-blur-md"><div className={cn(W, 'flex h-16 items-center justify-between')}><Link href={bn ? '/' : '/en'}><Logo /></Link><nav className="flex items-center gap-1 font-medium"><Link className="flex min-h-11 items-center px-3 hover:underline" href={other} hrefLang={bn ? 'en' : 'bn'}>{bn ? 'English' : 'বাংলা'}</Link><a className="flex min-h-11 items-center rounded-md border border-input px-4 font-semibold hover:bg-muted" href="/login">{bn ? 'লগইন' : 'Log in'}</a></nav></div></header>;
}
export function SiteFooter({ lang }: { lang: Lang }) {
  const bn = lang === 'bn', p = bn ? '' : '/en';
  return <footer className="border-t text-muted-foreground"><div className={cn(W, 'flex flex-wrap items-center justify-between gap-4 py-8')}><p>BatchKhata, SoftOnli Tech</p><nav className="flex flex-wrap gap-x-6">{[[`${p}/privacy`, bn ? 'গোপনীয়তা নীতি' : 'Privacy policy'], [`${p}/terms`, bn ? 'শর্তাবলি' : 'Terms'], ['/login', bn ? 'লগইন' : 'Log in']].map(([h, x]) => <a key={h} className="flex min-h-11 items-center hover:underline" href={h}>{x}</a>)}</nav></div></footer>;
}
/** `crop` shows only the top of the screen, cut off by the card it sits in. */
const Shot = ({ src, alt, first, crop }: { src: string; alt: string; first?: boolean; crop?: boolean }) => <div className={cn('mx-auto w-full max-w-[270px] overflow-hidden rounded-[2rem] border-[6px] border-ink bg-card shadow-lift', crop && 'max-w-[250px] rounded-b-none border-b-0')}><Image src={src} alt={alt} width={390} height={760} priority={first} sizes="270px" /></div>;

export function Landing({ lang }: { lang: Lang }) {
  const bn = lang === 'bn';
  const t = (b: string, e: string) => (bn ? b : e);
  const n = (x: number) => (bn ? toBnDigits(x) : String(x));
  const taka = (p: number) => formatTaka(p, lang);
  const Start = ({ light }: { light?: boolean }) => <a href="/signup" className={cn('inline-flex min-h-13 items-center justify-center rounded-lg px-7 text-lg font-bold transition-colors', light ? 'bg-white text-primary hover:bg-white/90' : 'bg-primary text-primary-foreground hover:bg-primary/90')}>{t('ফ্রি শুরু করুন', 'Start free')}</a>;
  const H = ({ children }: { children: ReactNode }) => <h2 className="text-3xl leading-tight font-bold text-balance sm:text-4xl">{children}</h2>;
  const smsSoon = !site.smsLive;
  const features: { img: string; title: string; text: string; soon?: boolean }[] = [
    { img: 'dues', title: t('বকেয়ার খাতা', 'The dues list'), text: t('প্রতি মাসের ১ তারিখে সবার বেতন নিজে থেকে যোগ হয়। কে কত মাস দেয়নি, ব্যাচ ধরে দেখুন। আংশিক, অগ্রিম, ছাড়, সব হিসাব মেলে।', 'Every student’s fee is added on the 1st of the month. See who owes what, batch by batch. Part payments, advances and discounts all add up.') },
    { img: 'receipt', title: t('নম্বরসহ রসিদ', 'Numbered receipts'), text: t('টাকা নিলেই রসিদ। ছবি করে শেয়ার করুন বা প্রিন্ট দিন। ভুল হলে মোছা যায় না, শুধু বাতিল হয়। তাই কে কত নিয়েছে, দিন শেষে পরিষ্কার।', 'A receipt for every payment, as an image or on paper. Nothing can be deleted, only reversed, so you know who collected what each day.') },
    { img: 'attendance', title: t('এক মিনিটে হাজিরা', 'Attendance in a minute'), text: t('সবাই উপস্থিত ধরা থাকে। শুধু অনুপস্থিতদের নামে চাপুন। ইন্টারনেট না থাকলেও চলে, পরে জমা হয়।', 'Everyone starts as present. Tap only the absent students. It works without internet and is sent later.') },
    { img: 'results', title: t('নম্বর দিলেই মেধাতালিকা', 'Marks in, ranks out'), text: t('মেধাক্রম ও গড় নিজে থেকে হয়। ফলাফলের শিট প্রিন্ট করুন।', 'Rank and average are worked out for you. Print the result sheet.') },
    { img: 'sms', soon: smsSoon, title: t('অভিভাবককে এসএমএস', 'SMS to guardians'), text: t('অনুপস্থিতি, রসিদ, বকেয়া মনে করানো, ফলাফল ও নোটিশ। পাঠানোর আগে খরচ দেখা যায়। রাত ৯টা থেকে সকাল ৯টা পর্যন্ত কোনো বকেয়ার এসএমএস যায় না।', 'Absence, receipts, fee reminders, results and notices. You see the cost first. No fee reminder goes out between 9 pm and 9 am.') },
  ];
  const faq = [
    [t('আমার তথ্য কতটা নিরাপদ?', 'Is my data safe?'), t('আপনার সেন্টারের তথ্য শুধু আপনি ও আপনার আমন্ত্রিত মানুষ দেখেন। শিক্ষকেরা টাকার হিসাব দেখেন না। আমরা কারও কাছে তথ্য দিই না বা বিক্রি করি না।', 'Only you and the people you invite can see your centre. Teachers never see money. We do not share or sell your data.')],
    [t('এসএমএসের খরচ কত?', 'What does SMS cost?'), t(`প্রতিটি ${taka(SMS_PRICE_PAISA)}, প্ল্যানের বাইরে আলাদা। বাংলায় ৭০ অক্ষরে একটি এসএমএস। পাঠানোর আগে মোট খরচ দেখা যায়। না পৌঁছালে টাকা ফেরত।`, `${taka(SMS_PRICE_PAISA)} each, separate from the plan. One Bangla SMS holds 70 characters. You see the total before sending, and failed messages are refunded.`) + (smsSoon ? t(' এসএমএস এখনও চালু হয়নি, শীঘ্রই হবে।', ' SMS is not live yet. It is coming soon.') : '')],
    [t('আমার তথ্য কি নামিয়ে নিতে পারব?', 'Can I take my data out?'), t('হ্যাঁ, যেকোনো সময় সব তথ্য এক্সেল ফাইলে নামাতে পারবেন। মেয়াদ শেষ হলেও পারবেন।', 'Yes. Export everything to Excel at any time, even after your plan ends.')],
    [t('বন্ধ করতে চাইলে?', 'What if I want to stop?'), t(`পরের মাসে টাকা না দিলেই হলো। মেয়াদের পর ${n(5)} দিন সময় থাকে, তারপর শুধু দেখা ও ডাউনলোড করা যায়। তথ্য ${n(90)} দিন রাখা হয়।`, `Just do not pay for the next month. You get 5 extra days, then you can still view and export. Data is kept for 90 days.`)],
    [t('শুরু করতে সাহায্য পাব?', 'Will you help me start?'), t('হ্যাঁ। এক্সেল থেকে একবারে সব শিক্ষার্থী আনা যায়। চাইলে আমরাই শিক্ষার্থীদের তালিকা তুলে দেব।', 'Yes. You can bring all students from Excel at once, or we can enter your students for you.')],
  ];
  const Feature = ({ f, wide }: { f: (typeof features)[number]; wide?: boolean }) => (
    <article className={cn('grid overflow-hidden rounded-2xl bg-background', wide ? 'lg:col-span-2 lg:grid-cols-2' : 'grid-rows-[auto_1fr]')}>
      <div className={cn('space-y-2 p-6 lg:p-8', wide && 'lg:self-center')}><h3 className={cn('font-bold', wide ? 'text-3xl' : 'text-2xl')}>{f.title}{f.soon && <span className="mt-2 block w-fit rounded-full bg-warn-bg px-3 py-1 text-sm font-medium whitespace-nowrap text-warn">{t('শীঘ্রই আসছে', 'Coming soon')}</span>}</h3><p className="text-lg text-muted-foreground">{f.text}</p></div>
      <div className={cn('h-80 self-end overflow-hidden px-6 pt-2', wide && 'lg:h-[27rem] lg:pt-10')}><Shot crop src={`/shots/${f.img}-${lang}.png`} alt={f.title} /></div>
    </article>
  );
  return (
    <>
      <SiteHeader lang={lang} other={bn ? '/en' : '/'} />
      <main>
        <section className="overflow-hidden bg-linear-to-b from-card to-primary-soft"><div className={cn(W, 'grid items-center gap-12 pt-10 md:grid-cols-[1fr_1.05fr] md:pt-16 lg:gap-16')}>
          <div className="space-y-6 md:pb-24"><h1 className="text-[2.6rem] leading-[1.12] font-extrabold text-balance sm:text-6xl">{t('কার বেতন বাকি, ', 'See every unpaid fee ')}<span className="text-primary">{t('এক মিনিটেই জানুন', 'in one minute')}</span></h1><p className="max-w-lg text-xl text-muted-foreground">{t('কোচিং সেন্টারের ফি, হাজিরা ও ফলাফল। খাতার মতো সহজ, আপনার ফোনে।', 'Fees, attendance and results for your coaching centre. As simple as a khata, on your phone.')}</p><div className="flex flex-wrap items-center gap-4"><Start /><span className="text-muted-foreground">{t('৩০ দিন ফ্রি, কার্ড লাগবে না', '30 days free, no card')}</span></div></div>
          <div className="relative -mb-40 md:-mb-10 md:h-[34rem]">
            <div className="absolute top-4 left-24 hidden w-[52rem] overflow-hidden rounded-xl border bg-card shadow-lift md:block"><Image src={`/shots/desk-${lang}.png`} alt={t('কম্পিউটারে BatchKhata-র বকেয়া তালিকা', 'The dues list on a computer')} width={1280} height={800} sizes="832px" /></div>
            <div className="relative md:absolute md:top-20 md:left-0 md:w-60"><Shot first src={`/shots/dues-${lang}.png`} alt={t('BatchKhata-র বকেয়া তালিকার ছবি', 'The dues list in BatchKhata')} /></div>
          </div>
        </div></section>
        <section className="relative border-t bg-card"><div className={cn(W, 'space-y-10 py-20')}><H>{t('মাসের শেষে এই ঝামেলাগুলো চেনা?', 'Does your month end like this?')}</H>
          <ul className="grid gap-x-10 gap-y-6 text-lg md:grid-cols-3">{[[NotebookText, t('কে বেতন দেয়নি, খাতা ঘেঁটেও নিশ্চিত হওয়া যায় না', 'You go through the khata and still are not sure who has not paid')], [UserX, t('অভিভাবক জানতে পারেন না যে সন্তান আজ আসেনি', 'Parents find out about an absence days later, or never')], [PenLine, t('পরীক্ষার ফল হাতে লিখে একজন একজন করে পাঠাতে হয়', 'Results are written by hand and sent one by one')]].map(([I, x]) => { const Icon = I as LucideIcon; return <li key={x as string} className="flex gap-4 md:flex-col"><span className="grid size-12 shrink-0 place-items-center rounded-lg bg-due-soft text-due"><Icon className="size-6" /></span><span>{x as string}</span></li>; })}</ul></div></section>
        <section className="bg-card"><div className={cn(W, 'space-y-10 pb-20')}><H>{t('ভেতরে যা আছে', 'What is inside')}</H>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-6"><Feature wide f={features[0]!} />{features.slice(1).map((f) => <Feature key={f.img} f={f} />)}</div></div></section>
        <section className="bg-background"><div className={cn(W, 'space-y-10 py-20')}><H>{t('শুরু করতে তিনটি ধাপ', 'Three steps to start')}</H><ol className="grid gap-4 md:grid-cols-3 lg:gap-6">{[[t('শিক্ষার্থী যোগ করুন', 'Add students'), t('এক্সেল থেকে একবারে, বা একজন একজন করে।', 'All at once from Excel, or one by one.')], [t('হাজিরা নিন', 'Take attendance'), t('শিক্ষক নিজের ফোন থেকেই নেবেন।', 'Teachers do it on their own phones.')], [t('ফি জমা নিন', 'Collect fees'), t('বকেয়া নিজে থেকে কমবে, রসিদ তৈরি হবে।', 'The due goes down by itself and a receipt is ready.')]].map(([a, b], k) => <li key={a} className="surface p-6"><span className="grid size-10 place-items-center rounded-full bg-primary text-lg font-bold text-white">{n(k + 1)}</span><p className="mt-5 text-xl font-bold">{a}</p><p className="mt-1 text-lg text-muted-foreground">{b}</p></li>)}</ol><Start /></div></section>
        <section id="pricing" className="bg-card"><div className={cn(W, 'space-y-10 py-20')}><H>{t('শিক্ষার্থী যত, খরচ তত', 'Pay by the size of your centre')}</H>
          <div className="grid gap-4 md:grid-cols-3 lg:gap-6">{PLAN_KEYS.map((k) => { const p = PLANS[k]; return <div key={k} className="surface p-6 lg:p-8"><h3 className="text-xl font-bold">{p.name[bn ? 0 : 1]}</h3><p className="text-muted-foreground">{t(`${n(p.limit)} জন শিক্ষার্থী পর্যন্ত`, `Up to ${p.limit} students`)}</p><p className="tnum mt-6 text-5xl font-extrabold">{taka(p.monthly)}<span className="text-base font-medium text-muted-foreground">/{t('মাস', 'month')}</span></p><p className="tnum mt-2 text-muted-foreground">{t(`বছরে ${taka(p.yearly)}, ২ মাস ফ্রি`, `${taka(p.yearly)} a year, 2 months free`)}</p></div>; })}</div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[t('সব প্ল্যানে সব সুবিধা', 'Every plan has every feature'), t('কোনো সেটআপ খরচ নেই', 'No setup fee'), t(`এসএমএস আলাদা, প্রতিটি ${taka(SMS_PRICE_PAISA)}`, `SMS is separate, ${taka(SMS_PRICE_PAISA)} each`), t('যতজন খুশি শিক্ষক যোগ করুন', 'Add as many teachers as you like')].map((x) => <li key={x} className="flex items-center gap-2"><Check className="size-5 shrink-0 text-paid" />{x}</li>)}</ul></div></section>
        <section className="bg-background"><div className={cn(W, 'grid gap-8 py-20 md:grid-cols-[1fr_1.8fr]')}><H>{t('যা জানতে চান', 'Questions')}</H><div className="space-y-3">{faq.map(([q, a]) => <details key={q} className="group surface px-5"><summary className="flex min-h-15 cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">{q}<ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" /></summary><p className="pb-5 text-lg text-muted-foreground">{a}</p></details>)}</div></div></section>
        <section className="bg-background"><div className={cn(W, 'pb-20')}><div className="flex flex-wrap items-center justify-between gap-8 rounded-2xl bg-primary p-8 text-white lg:p-14"><H>{t('এই মাসের খাতাটা এখানেই খুলুন', 'Open this month’s khata here')}</H><div className="flex flex-wrap items-center gap-4"><Start light />{site.whatsapp && <a className="inline-flex min-h-13 items-center gap-2 rounded-lg border border-white/60 px-6 text-lg font-semibold hover:bg-white/10" href={`https://wa.me/${site.whatsapp}`}><MessageCircle className="size-5" />WhatsApp</a>}{site.phone && <a className="inline-flex min-h-13 items-center gap-2 px-2 text-lg" href={`tel:+${site.phone}`}><Phone className="size-5" />{bn ? toBnDigits(localPhone(site.phone)) : localPhone(site.phone)}</a>}</div></div></div></section>
      </main>
      <SiteFooter lang={lang} />
    </>
  );
}
