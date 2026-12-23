'use client';
import { Activity, Bell, Building2, ChartColumn, FileSpreadsheet, Hourglass, LayoutDashboard, Menu as MenuIcon, MessageSquare, Search, Settings, UserRound, Users, Wallet, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Load } from '@/components/app/bits';
import { Mark } from '@/components/app/logo';
import { logout } from '@/components/app/shell';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useApi, useMe } from '@/lib/data';
import { LangProvider } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { type Overview, useAttention } from './overview';

const NAV: { title: string; items: { href: string; label: string; icon: LucideIcon }[] }[] = [
  { title: 'Overview', items: [{ href: '/admin', label: 'Dashboard', icon: LayoutDashboard }, { href: '/admin/analytics', label: 'Analytics', icon: ChartColumn }, { href: '/admin/reports', label: 'Reports', icon: FileSpreadsheet }] },
  { title: 'Customers', items: [{ href: '/admin/centres', label: 'Centres', icon: Building2 }, { href: '/admin/users', label: 'Users', icon: Users }, { href: '/admin/waitlist', label: 'Waiting list', icon: Hourglass }] },
  { title: 'Money', items: [{ href: '/admin/payments', label: 'Payments', icon: Wallet }, { href: '/admin/sms', label: 'SMS', icon: MessageSquare }] },
  { title: 'System', items: [{ href: '/admin/activity', label: 'Activity log', icon: Activity }, { href: '/admin/settings', label: 'Settings', icon: Settings }] },
];
/** English only: a tool for the SoftOnli team. Dark ink instead of the red cover, so nobody mistakes it for a centre's own pages. */
function Nav({ waiting, onPick }: { waiting: number; onPick?: () => void }) {
  const path = usePathname();
  return (
    <>
      <Link href="/admin" onClick={onPick} className="flex h-16 shrink-0 items-center gap-2.5 px-5 text-lg leading-tight font-bold"><Mark className="size-8 rounded-sm " /><span>BatchKhata<span className="block text-xs font-normal text-white/70">Platform admin</span></span></Link>
      <nav aria-label="Admin" className="flex-1 space-y-4 overflow-y-auto px-3 py-3">{NAV.map((g) => <div key={g.title}><p className="px-3 pb-1 text-xs font-medium text-white/60">{g.title}</p>{g.items.map((i) => {
        const on = i.href === '/admin' ? path === i.href : path.startsWith(i.href);
        return <Link key={i.href} href={i.href} onClick={onPick} aria-current={on ? 'page' : undefined} className={cn('flex min-h-10 items-center gap-3 rounded-md px-3 font-medium text-white/75 transition-colors hover:bg-white/8 hover:text-white', on && 'bg-primary font-semibold text-white hover:bg-primary')}><i.icon className="size-[1.125rem] shrink-0" />{i.label}{i.href === '/admin/waitlist' && waiting > 0 && <span className="tnum ml-auto rounded-full bg-cover px-2 text-xs leading-5 text-white" aria-label={`${waiting} waiting`}>{waiting}</span>}</Link>;
      })}</div>)}</nav>
    </>
  );
}
function Header({ o, open }: { o: Overview; open: () => void }) {
  const router = useRouter();
  const me = useMe();
  const say = useAttention();
  const [q, setQ] = useState('');
  return (
    <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-card/85 px-3 backdrop-blur-md lg:px-6">
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={open}><MenuIcon className="size-5" /></Button>
      <form role="search" className="relative min-w-0 flex-1 sm:max-w-md" onSubmit={(e) => { e.preventDefault(); router.push(`/admin/centres?q=${encodeURIComponent(q.trim())}`); }}><Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input type="search" aria-label="Find a centre" placeholder="Find a centre or owner" className="border-transparent bg-muted pl-9 shadow-none" value={q} onChange={(e) => setQ(e.target.value)} /></form>
      <div className="ml-auto flex items-center gap-1">
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="relative" aria-label={`Needs attention: ${o.attentionCount}`}><Bell className="size-5" />{o.attentionCount > 0 && <span className="tnum absolute top-1 right-1 min-w-4.5 rounded-full bg-cover px-1 text-center text-[0.6875rem] leading-4.5 text-white">{o.attentionCount}</span>}</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-1.5rem)]"><DropdownMenuLabel>Needs attention</DropdownMenuLabel><DropdownMenuSeparator />{!o.attention.length && <p className="p-3 text-sm text-muted-foreground">All good. Nothing to follow up.</p>}{o.attention.map((a) => <DropdownMenuItem key={a.id} asChild><Link href={`/admin/centres/${a.id}`} className="flex-col items-start gap-0 py-2"><b className="font-medium">{a.name}</b><span className="text-sm text-muted-foreground">{say(a)}</span></Link></DropdownMenuItem>)}</DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" className="px-2" aria-label="Your account"><span className="grid size-8 place-items-center rounded-full bg-secondary"><UserRound className="size-4" /></span><span className="hidden max-w-36 truncate md:inline">{me.data?.user.name}</span></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60"><DropdownMenuLabel className="font-normal"><b className="block font-medium">{me.data?.user.name}</b><span className="block truncate text-sm text-muted-foreground">{me.data?.user.email}</span></DropdownMenuLabel><DropdownMenuSeparator />{me.data?.centre && <><DropdownMenuItem asChild className="min-h-10"><Link href="/app">Open my centre</Link></DropdownMenuItem><DropdownMenuItem asChild className="min-h-10"><Link href="/app/account">Change password</Link></DropdownMenuItem></>}<DropdownMenuItem className="min-h-10" onSelect={() => void logout()}>Log out</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
function Inner({ children }: { children: ReactNode }) {
  const q = useApi<Overview>('/admin/overview');
  const [menu, setMenu] = useState(false);
  // Someone who is not an admin gets "Not found." and never sees the menu.
  if (!q.data) return <div className="mx-auto max-w-3xl p-6"><Load q={q}>{() => null}</Load></div>;
  return (
    <div className="lg:flex">
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col bg-ink text-white lg:flex"><Nav waiting={q.data.waiting} /></aside>
      <Sheet open={menu} onOpenChange={setMenu}><SheetContent side="left" aria-describedby={undefined} className="w-64 gap-0 border-0 bg-ink p-0 text-white"><SheetTitle className="sr-only">Menu</SheetTitle><Nav waiting={q.data.waiting} onPick={() => setMenu(false)} /></SheetContent></Sheet>
      <div className="min-w-0 flex-1"><Header o={q.data} open={() => setMenu(true)} /><main>{children}</main></div>
    </div>
  );
}
export const AdminShell = ({ children }: { children: ReactNode }) => <LangProvider fixed="en"><Inner>{children}</Inner></LangProvider>;
