'use client';
import { ChevronRight, Download, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { dhakaDate } from '@batchkhata/shared/client';
import { Card, Confirm, Page, Section } from '@/components/app/bits';
import { SampleButton } from '@/components/app/sample';
import { logout, navFor, switchCentre, useCentre } from '@/components/app/shell';
import { Button } from '@/components/ui/button';
import { api, clearDevice, download } from '@/lib/api';
import { useAction, useApi } from '@/lib/data';
import { setLang, useI18n } from '@/lib/i18n';
import { usePending } from '@/lib/offline';
import type { Home } from '@/lib/types';

export default function More() {
  const { t, lang, n } = useI18n();
  const { me, centre, owner } = useCentre();
  const home = useApi<Home>(owner ? '/home' : null);
  const pending = usePending().filter((p) => p.userId === me.user.id);
  const [ask, setAsk] = useState(false);
  const save = useAction(() => download('/export', `batchkhata-${dhakaDate(new Date())}.xlsx`));
  const out = useAction(logout);
  const row = 'flex min-h-13 w-full items-center gap-3 px-4 text-left font-medium hover:bg-muted/60';
  const link = (href: string, text: string, Icon?: LucideIcon) => <li key={href}><Link href={href} className={row}>{Icon && <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary-soft text-primary"><Icon className="size-[1.125rem]" /></span>}<span className="min-w-0 flex-1">{text}</span><ChevronRight className="size-4 text-muted-foreground" /></Link></li>;
  const list = 'khata';
  return (
    <Page wide title={t('আরও', 'More')}><div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        {navFor(centre.role).map((g) => ({ ...g, items: g.items.filter((x) => !x.phone) })).filter((g) => g.items.length).map((g) => <Section key={g.title[1]} title={t(g.title[0], g.title[1])}><ul className={list}>{g.items.map((x) => link(x.href, t(x.label[0], x.label[1]), x.icon))}</ul></Section>)}
      </div>
      <div className="space-y-4">
      {owner && <Section title={t('আপনার তথ্য', 'Your data')}><ul className={list}><li><button type="button" className={row} disabled={save.isPending} onClick={() => save.mutate()}><span className="grid size-9 shrink-0 place-items-center rounded-md bg-paid-soft text-paid"><Download className="size-[1.125rem]" /></span>{save.isPending ? t('ফাইল তৈরি হচ্ছে…', 'Making the file…') : t('সব তথ্য এক্সেলে নামান', 'Export all data to Excel')}</button></li></ul>{home.data?.office?.hasSample && <SampleButton loaded />}</Section>}
      <Section title={t('আমার অ্যাকাউন্ট', 'My account')}>
        <Card><p className="font-semibold">{me.user.name}</p><p className="tnum text-sm text-muted-foreground">{n(me.user.phone)}, {me.user.email}</p></Card>
        <ul className={list}>
          {me.centres.filter((c) => c.id !== centre.id).map((c) => <li key={c.id}><button type="button" className={row} onClick={() => void switchCentre(c.id)}>{t(`${c.name}-এ যান`, `Switch to ${c.name}`)}</button></li>)}
          <li><button type="button" className={row} onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}>{lang === 'bn' ? 'Use in English' : 'বাংলায় ব্যবহার করুন'}</button></li>
          {link('/app/account', t('পাসওয়ার্ড বদলান', 'Change password'))}{me.user.isPlatformAdmin && link('/admin', 'Platform admin')}
        </ul>
        <Button variant="outline" className="w-full" onClick={() => (pending.length ? setAsk(true) : out.mutate())}>{t('লগআউট', 'Log out')}</Button>
      </Section></div>
      </div>
      <Confirm open={ask} onClose={() => setAsk(false)} danger title={t('হাজিরা এখনও জমা হয়নি', 'Attendance is not sent yet')} action={t('তবুও লগআউট', 'Log out anyway')} busy={out.isPending} onConfirm={() => { clearDevice(); out.mutate(); }}><p>{t(`${n(pending.length)}টি হাজিরা এই ফোনে আছে। লগআউট করলে মুছে যাবে।`, `${pending.length} attendance lists are only on this phone. Logging out deletes them.`)}</p></Confirm>
    </Page>
  );
}
