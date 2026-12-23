'use client';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { setLang, useI18n } from '@/lib/i18n';
import { Logo } from './logo';

export function AuthPage({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  const { lang } = useI18n();
  const { t } = useI18n();
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col bg-card">
        <header className="flex h-16 items-center justify-between px-4 sm:px-8"><Link href={lang === 'en' ? '/en' : '/'}><Logo /></Link><LangSwitch /></header>
        <main className="mx-auto w-full max-w-md flex-1 space-y-6 px-4 py-8 lg:flex lg:flex-col lg:justify-center lg:pb-24"><div><h1 className="text-3xl leading-tight font-bold">{title}</h1>{intro && <div className="mt-2 text-muted-foreground">{intro}</div>}</div>{children}</main>
      </div>
      <aside className="relative hidden overflow-hidden bg-primary text-white lg:block"><div className="sticky top-0 flex h-dvh flex-col items-center gap-14 px-12 pt-[12vh]"><p className="max-w-md text-center text-4xl leading-tight font-bold text-balance">{t('কার বেতন বাকি, এক মিনিটেই জানুন', 'See every unpaid fee in one minute')}</p><div className="w-88 shrink-0 overflow-hidden rounded-[2.25rem] border-8 border-ink shadow-2xl"><Image src={`/shots/dues-${lang}.png`} alt="" width={390} height={760} sizes="352px" /></div></div></aside>
    </div>
  );
}
export function LangSwitch({ className = '' }: { className?: string }) {
  const { lang } = useI18n();
  return <button type="button" className={`min-h-11 px-2 font-medium underline-offset-4 hover:underline ${className}`} onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}>{lang === 'bn' ? 'English' : 'বাংলা'}</button>;
}
