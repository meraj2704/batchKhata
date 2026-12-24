'use client';
import { useState } from 'react';
import { parseTaka, type Lang } from '@batchkhata/shared/client';
import { Busy, Field, Load, MoneyInput, Page, Select, takaText } from '@/components/app/bits';
import { useCentre } from '@/components/app/shell';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/panel/panel';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { Settings } from '@/lib/types';

function Form({ s }: { s: Settings }) {
  const { t } = useI18n();
  const { canWrite } = useCentre();
  const [f, set] = useState({ ...s, address: s.address ?? '', phone: s.phone ?? '', low: takaText(s.lowBalancePaisa) });
  const m = useAction(() => { const { low, ...b } = f; return api.put('/centre', { ...b, phone: f.phone || null, lowBalancePaisa: parseTaka(low) ?? -1 }); }, { done: t('সেটিংস সেভ হয়েছে', 'Settings saved') });
  const text = (k: 'name' | 'smsName' | 'area' | 'address' | 'phone', label: string, p: object = {}, hint?: string) => <Field label={label} hint={hint}><Input name={k} value={f[k]} onChange={(e) => set({ ...f, [k]: e.target.value })} {...p} /></Field>;
  const flag = (k: 'autoAbsenceSms' | 'autoReceiptSms', label: string) => <label className="flex min-h-11 items-center justify-between gap-3"><span>{label}</span><Switch checked={f[k]} onCheckedChange={(v) => set({ ...f, [k]: v })} /></label>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }}><fieldset disabled={!canWrite} className="space-y-4">
      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
        <Panel title={t('সেন্টারের পরিচয়', 'About the centre')} sub={t('নাম, ঠিকানা ও ফোন রসিদে থাকে', 'Name, address and phone are shown on receipts')}><div className="space-y-4">
          {text('name', t('সেন্টারের নাম', 'Centre name'), { required: true, maxLength: 100 })}
          {text('area', t('এলাকা', 'Area'), { required: true, maxLength: 100 })}
          {text('address', t('ঠিকানা (রসিদে থাকবে)', 'Address (shown on receipts)'), { maxLength: 200 })}
          {text('phone', t('ফোন (রসিদে থাকবে)', 'Phone (shown on receipts)'), { type: 'tel' })}
        </div></Panel>
        <Panel title={t('এসএমএস', 'SMS')} sub={t('কখন, কী ভাষায় আর কী নামে যাবে', 'When it goes out, in which language and name')}><div className="space-y-4">
          {text('smsName', t('এসএমএসে ছোট নাম', 'Short name for SMS'), { required: true, maxLength: 20 }, t('ছোট হলে এসএমএস এক অংশে থাকে, খরচ কম', 'A short name keeps each SMS in one part, so it costs less'))}
          <Field label={t('এসএমএসের ভাষা', 'SMS language')}><Select value={f.smsLang} onChange={(e) => set({ ...f, smsLang: e.target.value as Lang })}><option value="bn">বাংলা</option><option value="en">English</option></Select></Field>
          {flag('autoAbsenceSms', t('হাজিরা নিশ্চিত হলে অনুপস্থিতির এসএমএস পাঠান', 'Send an absence SMS when attendance is confirmed'))}
          {flag('autoReceiptSms', t('ফি জমা নেওয়ার সময় রসিদ এসএমএস চালু রাখুন', 'Turn on receipt SMS by default when collecting a fee'))}
          <Field label={t('কত টাকার নিচে নামলে সতর্ক করব?', 'Warn me when the SMS balance is below')}><MoneyInput value={f.low} onChange={(low) => set({ ...f, low })} /></Field>
        </div></Panel>
      </div>
      <Busy busy={m.isPending} size="lg" className="w-full md:w-auto">{t('সেভ করুন', 'Save')}</Busy>
    </fieldset></form>
  );
}
export default function SettingsPage() {
  const { t } = useI18n();
  const q = useApi<Settings>('/centre');
  return <Page wide title={t('সেন্টারের সেটিংস', 'Centre settings')} back="/app/more"><Load q={q}>{(s) => <Form s={s} />}</Load></Page>;
}
