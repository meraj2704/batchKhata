'use client';
import { useQueryClient } from '@tanstack/react-query';
import { Banknote, Bell, BookOpen, Building2, CalendarCheck, CalendarX, ChartColumn, ClipboardList, CreditCard, FileSpreadsheet, HandCoins, History, Home, Layers, Megaphone, Menu as MenuIcon, MessageSquare, Plus, Search, Settings, UserCog, UserPlus, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { PLANS } from '@batchkhata/shared/client';
import { Button } from '@/components/ui/button';
import { api, clearDevice } from '@/lib/api';
import { useApi, useMe } from '@/lib/data';
import { setLang, useI18n } from '@/lib/i18n';
import { flush, useOnline, usePending } from '@/lib/offline';
import type { Home as HomeData, Me } from '@/lib/types';
import { cn } from '@/lib/utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Avatar, Load } from './bits';
import { Mark } from './logo';

type Item = { href: string; label: [string, string]; icon: LucideIcon; for?: 'office' | 'owner'; phone?: boolean };
/** The whole menu, in the order of a working day. On a phone the marked ones are tabs and the rest is under More. */
export const NAV: { title: [string, string]; items: Item[] }[] = [
  { title: ['এক নজরে', 'Overview'], items: [
    { href: '/app', label: ['হোম', 'Home'], icon: Home, phone: true }, { href: '/app/analytics', label: ['বিশ্লেষণ', 'Analytics'], icon: ChartColumn, for: 'owner' }, { href: '/app/reports', label: ['রিপোর্ট', 'Reports'], icon: FileSpreadsheet, for: 'owner' },
  ] },
  { title: ['প্রতিদিনের কাজ', 'Daily work'], items: [
    { href: '/app/dues', label: ['বকেয়া', 'Dues'], icon: BookOpen, for: 'office', phone: true }, { href: '/app/attendance', label: ['হাজিরা', 'Attendance'], icon: CalendarCheck, phone: true },
    { href: '/app/cash', label: ['দৈনিক জমা', 'Daily cash'], icon: Banknote, for: 'office' }, { href: '/app/exams', label: ['পরীক্ষা', 'Exams'], icon: ClipboardList }, { href: '/app/messages', label: ['এসএমএস', 'SMS'], icon: MessageSquare, for: 'office' },
  ] },
  { title: ['মানুষ', 'People'], items: [
    { href: '/app/students', label: ['শিক্ষার্থী', 'Students'], icon: Users, phone: true }, { href: '/app/batches', label: ['ব্যাচ', 'Batches'], icon: Layers }, { href: '/app/staff', label: ['শিক্ষক ও স্টাফ', 'Teachers and staff'], icon: UserCog, for: 'owner' },
  ] },
  { title: ['সেন্টার', 'Centre'], items: [
    { href: '/app/billing', label: ['প্ল্যান ও পেমেন্ট', 'Plan and payment'], icon: CreditCard, for: 'owner' }, { href: '/app/settings', label: ['সেটিংস', 'Settings'], icon: Settings, for: 'owner' }, { href: '/app/history', label: ['পরিবর্তনের ইতিহাস', 'Change history'], icon: History, for: 'owner' },
  ] },
];
const MORE: Item = { href: '/app/more', label: ['আরও', 'More'], icon: MenuIcon };
const may = (i: Item, role: string) => !i.for || role === 'OWNER' || (i.for === 'office' && role === 'ASSISTANT');
export const navFor = (role: string) => NAV.map((g) => ({ ...g, items: g.items.filter((i) => may(i, role)) })).filter((g) => g.items.length);
const isOn = (path: string, href: string) => (href === '/app' ? path === '/app' : path.startsWith(href));

function Strip({ children, tone = 'warn', href, link, className }: { children: ReactNode; tone?: 'warn' | 'due'; href?: string; link?: string; className?: string }) {
  return <div className={cn('no-print border-b px-4 py-2 text-sm lg:px-6', tone === 'due' ? 'bg-due text-white' : 'bg-warn-bg text-warn', className)}><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3"><span>{children}</span>{href && <Link href={href} className="font-semibold underline">{link}</Link>}</div></div>;
}
function Strips({ me }: { me: Me }) {
  // Trial days are always visible (L6). SMS notes stay on the pages where they matter, so they do not fill a small screen.
  const path = usePathname();
  const sms = path === '/app' || path === '/app/messages';
  const { t, n, taka } = useI18n();
  const online = useOnline();
  const pending = usePending().filter((p) => p.userId === me.user.id && p.centreId === me.centre!.id);
  const c = me.centre!;
  const owner = c.role === 'OWNER';
  const pay = owner ? { href: '/app/billing', link: t('পেমেন্ট করুন', 'Pay') } : {};
  return (
    <>
      {!online && <Strip>{t('ইন্টারনেট নেই। হাজিরা নেওয়া যাবে, পরে নিজে থেকে জমা হবে।', 'No internet. You can still take attendance; it is sent later by itself.')}</Strip>}
      {pending.length > 0 && <Strip href="/app/attendance" link={t('দেখুন', 'View')}>{t(`${n(pending.length)}টি হাজিরা জমার অপেক্ষায়`, `${pending.length} attendance waiting to be sent`)}</Strip>}
      {c.access.state === 'READ_ONLY' && <Strip tone="due" {...pay}>{t('মেয়াদ শেষ। এখন শুধু দেখা ও ডাউনলোড করা যাবে।', 'Your plan has ended. You can only view and export.')}</Strip>}
      {c.access.state === 'GRACE' && <Strip tone="due" {...pay}>{t(`প্ল্যানের মেয়াদ শেষ। ${n(c.access.daysLeft)} দিন পর শুধু দেখা যাবে।`, `Your plan has ended. In ${c.access.daysLeft} days you can only view.`)}</Strip>}
      {/* An owner on a computer sees the same in the menu, see PlanCard. */}
      {c.access.state === 'TRIAL' && <Strip {...pay} className={cn(owner && c.access.daysLeft > 7 && 'md:hidden')}>{t(`ফ্রি ট্রায়ালের ${n(c.access.daysLeft)} দিন বাকি`, `${c.access.daysLeft} days left in your free trial`)}</Strip>}
      {c.access.state === 'ACTIVE' && c.access.daysLeft <= 7 && owner && <Strip {...pay}>{t(`প্ল্যানের ${n(c.access.daysLeft)} দিন বাকি`, `${c.access.daysLeft} days left in your plan`)}</Strip>}
      {c.lowBalance && sms && !me.smsTestMode && <Strip href="/app/messages" link={t('দেখুন', 'View')}>{t(`এসএমএস ব্যালেন্স কম: ${taka(c.smsBalancePaisa!)}`, `SMS balance is low: ${taka(c.smsBalancePaisa!)}`)}</Strip>}
      {me.smsTestMode && c.role !== 'TEACHER' && sms && <Strip>{t('এসএমএস টেস্ট মোড: অভিভাবকের কাছে কিছু যাচ্ছে না', 'SMS test mode: nothing reaches guardians')}</Strip>}
    </>
  );
}
function Blocked({ me }: { me: Me }) {
  const { t } = useI18n();
  return <main className="mx-auto max-w-md space-y-4 p-6"><h1 className="text-2xl font-bold">{t('সেন্টারটি বন্ধ রাখা হয়েছে', 'This centre is suspended')}</h1><p>{me.centre!.suspendReason}</p><p>{t('আমাদের সাথে যোগাযোগ করুন। আপনার তথ্য নিরাপদ আছে।', 'Please contact us. Your data is safe.')}</p><Button variant="outline" onClick={logout}>{t('লগআউট', 'Log out')}</Button></main>;
}
export async function logout() {
  await api.post('/auth/logout');
  clearDevice();
  if ('caches' in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
  location.replace('/login');
}

/** Sends waiting attendance whenever there is a connection. */
function useSync(me: Me) {
  const qc = useQueryClient();
  const { t, n } = useI18n();
  const count = usePending().length;
  useEffect(() => {
    if (!count) return;
    const run = async () => {
      const sent = await flush(me.user.id, me.centre!.id);
      if (sent) { toast.success(t(`${n(sent)}টি হাজিরা জমা হয়েছে`, `${sent} attendance sent`)); await qc.invalidateQueries(); }
    };
    void run();
    const timer = setInterval(run, 20_000);
    window.addEventListener('online', run);
    return () => { clearInterval(timer); window.removeEventListener('online', run); };
  }, [count, me, qc, t, n]);
}

/** What needs a hand today. The dues list is left out on purpose: it is never empty, so the bell would never be quiet. */
function useAlerts(me: Me, home?: HomeData) {
  const { t, n, taka } = useI18n();
  const c = me.centre!, list: { href: string; icon: LucideIcon; title: string; text: string }[] = [];
  if (home?.toMark?.length) list.push({ href: '/app/attendance', icon: CalendarX, title: t(`${n(home.toMark.length)}টি ব্যাচের আজকের হাজিরা বাকি`, `Attendance not taken in ${home.toMark.length} ${home.toMark.length === 1 ? 'batch' : 'batches'} today`), text: home.toMark.map((b) => b.name).join(', ') });
  if (c.lowBalance && !me.smsTestMode) list.push({ href: '/app/messages', icon: MessageSquare, title: t('এসএমএস ব্যালেন্স কম', 'SMS balance is low'), text: t(`আছে ${taka(c.smsBalancePaisa!)}`, `${taka(c.smsBalancePaisa!)} left`) });
  if (c.role === 'OWNER' && (c.access.daysLeft <= 7 || c.access.state === 'GRACE' || c.access.state === 'READ_ONLY')) list.push({ href: '/app/billing', icon: CreditCard, title: c.access.state === 'READ_ONLY' ? t('মেয়াদ শেষ', 'Your plan has ended') : t('মেয়াদ শেষ হয়ে আসছে', 'Your time is running out'), text: c.access.state === 'READ_ONLY' ? t('শুধু দেখা ও ডাউনলোড করা যাবে', 'You can only view and export') : t(`${n(c.access.daysLeft)} দিন বাকি`, `${c.access.daysLeft} days left`) });
  return list;
}
function Alerts({ me, home }: { me: Me; home?: HomeData }) {
  const { t, n } = useI18n();
  const list = useAlerts(me, home);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="relative rounded-full" aria-label={t(`খবর: ${n(list.length)}`, `Alerts: ${list.length}`)}><Bell className="size-5" />{list.length > 0 && <span className="tnum absolute top-1 right-1 min-w-4.5 rounded-full bg-due px-1 text-center text-[0.6875rem] leading-4.5 text-white ring-2 ring-card">{n(list.length)}</span>}</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-1.5rem)]"><DropdownMenuLabel>{t('যা দেখা দরকার', 'Needs attention')}</DropdownMenuLabel><DropdownMenuSeparator />
        {!list.length && <p className="p-3 text-sm text-muted-foreground">{t('সব ঠিক আছে। এখন কিছু বাকি নেই।', 'All good. Nothing is waiting.')}</p>}
        {list.map((a) => <DropdownMenuItem key={a.href} asChild><Link href={a.href} className="items-start gap-3 py-2.5"><span className="grid size-9 shrink-0 place-items-center rounded-md bg-warn-bg"><a.icon className="size-4.5 text-warn" /></span><span className="min-w-0"><b className="block font-medium">{a.title}</b><span className="line-clamp-2 text-sm text-muted-foreground">{a.text}</span></span></Link></DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
function QuickAdd({ owner }: { owner: boolean }) {
  const { t } = useI18n();
  const items: ([string, LucideIcon, string] | false)[] = [
    ['/app/dues', HandCoins, t('ফি জমা', 'Fee payment')], ['/app/students/new', UserPlus, t('শিক্ষার্থী', 'Student')], owner && ['/app/batches?new=1', Layers, t('ব্যাচ', 'Batch')],
    ['/app/exams?new=1', ClipboardList, t('পরীক্ষা', 'Exam')], ['/app/messages', Megaphone, t('নোটিশ', 'Notice')], owner && ['/app/staff', UserCog, t('শিক্ষক বা স্টাফ', 'Teacher or staff')],
  ];
  return <DropdownMenu><DropdownMenuTrigger asChild><Button className="max-sm:hidden"><Plus />{t('নতুন', 'New')}</Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-52">{items.map((x) => { if (!x) return null; const [href, Icon, text] = x; return <DropdownMenuItem key={href} asChild className="min-h-10"><Link href={href}><Icon />{text}</Link></DropdownMenuItem>; })}</DropdownMenuContent></DropdownMenu>;
}
/** Goes to another centre of the same person. Copies kept for offline use belong to the old one, so they go first. */
export async function switchCentre(centreId: string) {
  await api.post('/auth/switch-centre', { centreId });
  localStorage.removeItem('bk_cache:/auth/me'); localStorage.removeItem('bk_cache:/attendance/day');
  location.assign('/app');
}

/** Search, new, alerts and account. On a phone Students has its own search one tap away. */
function TopBar({ me, home }: { me: Me; home?: HomeData }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const waiting = usePending().length;
  const [q, setQ] = useState('');
  const c = me.centre!;
  const role = { OWNER: t('মালিক', 'Owner'), ASSISTANT: t('অফিস সহকারী', 'Office assistant'), TEACHER: t('শিক্ষক', 'Teacher') }[c.role];
  return (
    <>
      <form role="search" className="relative hidden w-full max-w-md md:block" onSubmit={(e) => { e.preventDefault(); router.push(`/app/students?q=${encodeURIComponent(q.trim())}`); }}><Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input type="search" aria-label={t('শিক্ষার্থী খুঁজুন', 'Find a student')} placeholder={t('শিক্ষার্থী খুঁজুন', 'Find a student')} className="border-transparent bg-muted pl-9 shadow-none" value={q} onChange={(e) => setQ(e.target.value)} /></form>
      <div className="ml-auto flex shrink-0 items-center gap-1 md:gap-2">
        {c.role !== 'TEACHER' && c.access.state !== 'READ_ONLY' && <QuickAdd owner={c.role === 'OWNER'} />}
        <Alerts me={me} home={home} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild><button type="button" aria-label={t('আমার অ্যাকাউন্ট', 'My account')} className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-full p-1 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring lg:rounded-md lg:pr-3"><Avatar name={me.user.name} /><span className="hidden leading-tight lg:block"><span className="block max-w-40 truncate text-sm font-semibold">{me.user.name}</span><span className="block text-xs text-muted-foreground">{role}</span></span></button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel className="font-normal"><b className="block font-semibold">{me.user.name}</b><span className="block truncate text-sm text-muted-foreground">{me.user.email}</span></DropdownMenuLabel><DropdownMenuSeparator />
            {me.centres.filter((x) => x.id !== c.id).map((x) => <DropdownMenuItem key={x.id} className="min-h-10" onSelect={() => void switchCentre(x.id)}><Building2 /><span className="truncate">{x.name}</span></DropdownMenuItem>)}
            {me.user.isPlatformAdmin && <DropdownMenuItem asChild className="min-h-10"><Link href="/admin">Platform admin</Link></DropdownMenuItem>}
            <DropdownMenuItem asChild className="min-h-10"><Link href="/app/account">{t('পাসওয়ার্ড বদলান', 'Change password')}</Link></DropdownMenuItem>
            <DropdownMenuItem className="min-h-10" onSelect={() => setLang(lang === 'bn' ? 'en' : 'bn')}>{lang === 'bn' ? 'Use in English' : 'বাংলায় দেখুন'}</DropdownMenuItem>
            {/* With unsent attendance on this device, logging out goes through the page that warns about it. */}
            <DropdownMenuItem className="min-h-10" onSelect={() => (waiting ? router.push('/app/more') : void logout())}>{t('লগআউট', 'Log out')}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );
}
/** The owner's plan at the foot of the menu: days left and how full it is. */
function PlanCard({ me, students }: { me: Me; students?: number }) {
  const { t, n, lang } = useI18n();
  const { access, plan } = me.centre!;
  const trial = access.state === 'TRIAL', limit = PLANS[trial ? 'PLUS' : plan].limit;
  return (
    <Link href="/app/billing" className="mx-3 mt-auto mb-3 block shrink-0 rounded-lg brand-gradient p-3.5 text-sm text-white shadow-card transition-shadow hover:shadow-lift">
      <span className="flex items-baseline justify-between gap-2"><b className="font-semibold">{trial ? t('ফ্রি ট্রায়াল', 'Free trial') : PLANS[plan].name[lang === 'bn' ? 0 : 1]}</b><span className="tnum">{access.state === 'READ_ONLY' ? t('মেয়াদ শেষ', 'Ended') : t(`${n(access.daysLeft)} দিন আছে`, `${access.daysLeft} days`)}</span></span>
      {students !== undefined && <><span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-white/25"><span className="block h-full rounded-full bg-white" style={{ width: `${Math.min(100, (students / limit) * 100)}%` }} /></span><span className="tnum mt-1.5 block text-white/90">{t(`${n(limit)} জনের মধ্যে ${n(students)} জন`, `${students} of ${limit} students`)}</span></>}
    </Link>
  );
}

function Inner({ me, children }: { me: Me; children: ReactNode }) {
  const { t, lang } = useI18n();
  const path = usePathname();
  useSync(me);
  useEffect(() => {
    if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return;
    navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then((r) => r.active?.postMessage('prepare'), () => undefined);
  }, []);
  const role = me.centre!.role, groups = navFor(role), blocked = me.centre!.access.state === 'SUSPENDED';
  const home = useApi<HomeData>(blocked ? null : '/home').data;
  const tabs = [...groups.flatMap((g) => g.items).filter((i) => i.phone || (role === 'TEACHER' && i.href === '/app/exams')), MORE];
  const pick = (x: [string, string]) => x[lang === 'bn' ? 0 : 1], text = (i: Item) => pick(i.label);
  if (blocked) return <Blocked me={me} />;
  const link = (i: Item) => { const on = isOn(path, i.href); return <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined} className={cn('flex min-h-10 items-center gap-3 rounded-md px-3 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground', on && 'bg-primary-soft font-semibold text-primary hover:bg-primary-soft hover:text-primary')}><i.icon className="size-[1.125rem] shrink-0" />{text(i)}</Link>; };
  return (
    <div className="md:flex">
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-card md:flex">
        <Link href="/app" className="flex min-h-16 shrink-0 items-center gap-2.5 border-b px-4 py-2 leading-tight font-bold"><Mark className="size-9 shrink-0" /><span className="line-clamp-2">{me.centre!.name}</span></Link>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <nav aria-label={t('মেনু', 'Menu')} className="space-y-3 px-3 py-3">{groups.map((g) => <div key={g.title[1]}><p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{pick(g.title)}</p>{g.items.map(link)}</div>)}</nav>
          {role === 'OWNER' && <PlanCard me={me} students={home?.office?.activeStudents} />}
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-30 border-b bg-card/85 backdrop-blur-md">
          <div className="flex h-14 items-center gap-2 px-4 md:h-16 lg:px-6"><Link href="/app" className="flex min-w-0 flex-1 items-center gap-2 leading-tight font-bold md:hidden"><Mark className="size-8 shrink-0" /><span className="truncate">{me.centre!.name}</span></Link><TopBar me={me} home={home} /></div>
        </header>
        <Strips me={me} />
        <main><Suspense>{children}</Suspense></main>
      </div>
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 grid border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((i) => { const on = i === MORE ? !tabs.some((x) => x !== MORE && isOn(path, x.href)) : isOn(path, i.href); return <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined} className={cn('flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground', on && 'font-semibold text-primary')}><span className={cn('grid h-7 w-12 place-items-center rounded-full', on && 'bg-primary-soft')}><i.icon className="size-5" /></span>{text(i)}</Link>; })}
      </nav>
    </div>
  );
}
export function Shell({ children }: { children: ReactNode }) {
  const me = useMe();
  useApi(usePathname() === '/app' ? '/home' : null); // starts together with the account, not after it
  const router = useRouter();
  const none = me.data && !me.data.centre;
  useEffect(() => { if (none) router.replace('/start'); }, [none, router]);
  return me.data?.centre ? <Inner me={me.data}>{children}</Inner> : <div className="mx-auto max-w-7xl p-4"><Load q={me}>{() => null}</Load></div>;
}
/** The logged-in person's centre. Only used below Shell, where it is always present. */
export function useCentre() {
  const me = useMe().data!;
  const c = me.centre!;
  return { me, centre: c, owner: c.role === 'OWNER', teacher: c.role === 'TEACHER', canWrite: c.access.state !== 'READ_ONLY' };
}
