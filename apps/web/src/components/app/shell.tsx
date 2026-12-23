'use client';
import { useQueryClient } from '@tanstack/react-query';
import { BookOpen, CalendarCheck, Home, Menu as MenuIcon, Users, Wallet, ClipboardList, MessageSquare, Banknote, Layers, Search, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api, clearDevice } from '@/lib/api';
import { useApi, useMe } from '@/lib/data';
import { setLang, useI18n } from '@/lib/i18n';
import { flush, useOnline, usePending } from '@/lib/offline';
import type { Me } from '@/lib/types';
import { cn } from '@/lib/utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Avatar, Load } from './bits';
import { Mark } from './logo';

type Item = { href: string; label: [string, string]; icon: LucideIcon; office?: boolean; phone?: boolean };
const NAV: Item[] = [
  { href: '/app', label: ['হোম', 'Home'], icon: Home, phone: true }, { href: '/app/dues', label: ['বকেয়া', 'Dues'], icon: BookOpen, office: true, phone: true },
  { href: '/app/attendance', label: ['হাজিরা', 'Attendance'], icon: CalendarCheck, phone: true }, { href: '/app/students', label: ['শিক্ষার্থী', 'Students'], icon: Users, phone: true },
  { href: '/app/exams', label: ['পরীক্ষা', 'Exams'], icon: ClipboardList }, { href: '/app/batches', label: ['ব্যাচ', 'Batches'], icon: Layers }, { href: '/app/cash', label: ['দৈনিক জমা', 'Daily cash'], icon: Banknote, office: true },
  { href: '/app/messages', label: ['এসএমএস', 'SMS'], icon: MessageSquare, office: true },
];
const MORE: Item = { href: '/app/more', label: ['আরও', 'More'], icon: MenuIcon };
const isOn = (path: string, href: string) => (href === '/app' ? path === '/app' : path.startsWith(href));

function Strip({ children, tone = 'warn', href, link }: { children: ReactNode; tone?: 'warn' | 'due'; href?: string; link?: string }) {
  return <div className={cn('no-print border-b px-4 py-2 text-sm lg:px-6', tone === 'due' ? 'bg-due text-white' : 'bg-warn-bg text-warn')}><div className="mx-auto flex max-w-6xl lg:px-2 flex-wrap items-center justify-between gap-x-3"><span>{children}</span>{href && <Link href={href} className="font-semibold underline">{link}</Link>}</div></div>;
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
      {c.access.state === 'TRIAL' && <Strip {...pay}>{t(`ফ্রি ট্রায়ালের ${n(c.access.daysLeft)} দিন বাকি`, `${c.access.daysLeft} days left in your free trial`)}</Strip>}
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

/** Search and account. On a phone only the account shows: Students has its own search one tap away. */
function TopBar({ me }: { me: Me }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const waiting = usePending().length;
  const [q, setQ] = useState('');
  const c = me.centre!;
  const role = { OWNER: t('মালিক', 'Owner'), ASSISTANT: t('অফিস সহকারী', 'Office assistant'), TEACHER: t('শিক্ষক', 'Teacher') }[c.role];
  return (
    <>
      <form role="search" className="relative hidden w-full max-w-md md:block" onSubmit={(e) => { e.preventDefault(); router.push(`/app/students?q=${encodeURIComponent(q.trim())}`); }}><Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input type="search" aria-label={t('শিক্ষার্থী খুঁজুন', 'Find a student')} placeholder={t('শিক্ষার্থী খুঁজুন', 'Find a student')} className="border-transparent bg-muted pl-9 shadow-none" value={q} onChange={(e) => setQ(e.target.value)} /></form>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><button type="button" aria-label={t('আমার অ্যাকাউন্ট', 'My account')} className="ml-auto flex min-h-11 shrink-0 items-center gap-2.5 rounded-full p-1 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring md:rounded-md md:pr-3"><Avatar name={me.user.name} /><span className="hidden leading-tight md:block"><span className="block max-w-40 truncate text-sm font-semibold">{me.user.name}</span><span className="block text-xs text-muted-foreground">{role}</span></span></button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="font-normal"><b className="block font-semibold">{me.user.name}</b><span className="block truncate text-sm text-muted-foreground">{me.user.email}</span></DropdownMenuLabel><DropdownMenuSeparator />
          {c.role === 'OWNER' && <DropdownMenuItem asChild className="min-h-10"><Link href="/app/settings">{t('সেন্টারের সেটিংস', 'Centre settings')}</Link></DropdownMenuItem>}
          {me.user.isPlatformAdmin && <DropdownMenuItem asChild className="min-h-10"><Link href="/admin">Platform admin</Link></DropdownMenuItem>}
          <DropdownMenuItem className="min-h-10" onSelect={() => setLang(lang === 'bn' ? 'en' : 'bn')}>{lang === 'bn' ? 'Use in English' : 'বাংলায় দেখুন'}</DropdownMenuItem>
          {/* With unsent attendance on this device, logging out goes through the page that warns about it. */}
          <DropdownMenuItem className="min-h-10" onSelect={() => (waiting ? router.push('/app/more') : void logout())}>{t('লগআউট', 'Log out')}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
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
  const items = NAV.filter((i) => !i.office || me.centre!.role !== 'TEACHER');
  const tabs = [...items.filter((i) => i.phone || (me.centre!.role === 'TEACHER' && i.href === '/app/exams')), MORE];
  const text = (i: Item) => i.label[lang === 'bn' ? 0 : 1];
  if (me.centre!.access.state === 'SUSPENDED') return <Blocked me={me} />;
  const link = (i: Item) => { const on = isOn(path, i.href); return <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined} className={cn('flex min-h-11 items-center gap-3 rounded-md px-3 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground', on && 'bg-primary-soft font-semibold text-primary hover:bg-primary-soft hover:text-primary')}><i.icon className="size-5 shrink-0" />{text(i)}</Link>; };
  return (
    <div className="md:flex">
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-card md:flex">
        <Link href="/app" className="flex min-h-16 shrink-0 items-center gap-2.5 px-4 py-2 leading-tight font-bold"><Mark className="size-9 shrink-0" /><span className="line-clamp-2">{me.centre!.name}</span></Link>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">{[...items, MORE].map(link)}</nav>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-30 border-b bg-card/85 backdrop-blur-md">
          <div className="flex h-14 items-center gap-2 px-4 md:h-16 lg:px-6"><Link href="/app" className="flex min-w-0 flex-1 items-center gap-2 leading-tight font-bold md:hidden"><Mark className="size-8 shrink-0" /><span className="truncate">{me.centre!.name}</span></Link><TopBar me={me} /></div>
        </header>
        <Strips me={me} />
        <main><Suspense>{children}</Suspense></main>
      </div>
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 grid border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((i) => { const on = isOn(path, i.href); return <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined} className={cn('flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground', on && 'font-semibold text-primary')}><span className={cn('grid h-7 w-12 place-items-center rounded-full', on && 'bg-primary-soft')}><i.icon className="size-5" /></span>{text(i)}</Link>; })}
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
  return me.data?.centre ? <Inner me={me.data}>{children}</Inner> : <div className="mx-auto max-w-6xl p-4"><Load q={me}>{() => null}</Load></div>;
}
/** The logged-in person's centre. Only used below Shell, where it is always present. */
export function useCentre() {
  const me = useMe().data!;
  const c = me.centre!;
  return { me, centre: c, owner: c.role === 'OWNER', teacher: c.role === 'TEACHER', canWrite: c.access.state !== 'READ_ONLY' };
}
