'use client';
import { useState } from 'react';
import { parseTaka, PLAN_KEYS, PLANS, SMS_PRICE_PAISA, TRIAL_DAYS, GRACE_DAYS, RETENTION_DAYS } from '@batchkhata/shared/client';
import { Busy, Field, Load, MoneyInput, Select, takaText } from '@/components/app/bits';
import { AdminPage, Panel } from '@/components/admin/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

interface S { signupMode: 'OPEN' | 'WAITLIST'; trialSmsPaisa: number; smsTestMode: boolean }
function Form({ s }: { s: S }) {
  const [f, set] = useState({ signupMode: s.signupMode, credit: takaText(s.trialSmsPaisa) });
  const m = useAction(() => api.put('/admin/settings', { signupMode: f.signupMode, trialSmsPaisa: parseTaka(f.credit) ?? -1 }), { done: 'Saved' });
  return <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>{s.smsTestMode && <p className="rounded-md border border-warn/40 bg-warn-bg p-3 text-warn">SMS is in test mode. Keep the waiting list on until a real gateway works and the pilot tests pass.</p>}<Field label="Sign-up"><Select value={f.signupMode} onChange={(e) => set({ ...f, signupMode: e.target.value as S['signupMode'] })}><option value="WAITLIST">Waiting list</option><option value="OPEN">Open to everyone</option></Select></Field><Field label="Free SMS balance for a new trial" hint="Given once, when a centre is created"><MoneyInput value={f.credit} onChange={(credit) => set({ ...f, credit })} /></Field><Busy busy={m.isPending}>Save</Busy></form>;
}
export default function SettingsPage() {
  const { taka } = useI18n();
  const q = useApi<S>('/admin/settings');
  return (
    <AdminPage title="Settings"><div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="New customers"><Load q={q}>{(s) => <Form s={s} />}</Load></Panel>
      <Panel title="Plans and rules" sub="Set in the code. Changing them needs a release."><table className="tnum w-full text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="py-2 font-medium">Plan</th><th className="py-2 text-right font-medium">Students</th><th className="py-2 text-right font-medium">Month</th><th className="py-2 text-right font-medium">Year</th></tr></thead><tbody>{PLAN_KEYS.map((p) => <tr key={p} className="border-b"><td className="py-2">{PLANS[p].name[1]}</td><td className="py-2 text-right">{PLANS[p].limit}</td><td className="py-2 text-right">{taka(PLANS[p].monthly)}</td><td className="py-2 text-right">{taka(PLANS[p].yearly)}</td></tr>)}</tbody></table><p className="mt-3 text-sm text-muted-foreground">Trial {TRIAL_DAYS} days. After a paid plan ends, {GRACE_DAYS} more days, then read only. Can be deleted {RETENTION_DAYS} days later. One SMS part costs {taka(SMS_PRICE_PAISA)}.</p></Panel>
    </div></AdminPage>
  );
}
