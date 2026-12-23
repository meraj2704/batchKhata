'use client';
import { Download, Upload } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { localPhone } from '@batchkhata/shared/client';
import { Busy, Card, Page } from '@/components/app/bits';
import { Button } from '@/components/ui/button';
import { api, download } from '@/lib/api';
import { useAction } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { ImportPreview } from '@/lib/types';

export default function Import() {
  const { t, n } = useI18n();
  const [p, setP] = useState<ImportPreview | null>(null);
  const [done, setDone] = useState<{ created: number; enrolled: number; skipped: number } | null>(null);
  const tpl = useAction(() => download('/students/import/template', 'batchkhata-students.xlsx'));
  const read = useAction((file: File) => { const f = new FormData(); f.set('file', file); return api.post<ImportPreview>('/students/import/preview', f); }, { onDone: (r) => { setP(r); setDone(null); } });
  const good = p?.rows.filter((r) => r.state === 'new' || r.state === 'enrol') ?? [];
  const save = useAction(() => api.post<NonNullable<typeof done>>('/students/import', { rows: good.map((r) => r.data) }), { onDone: (r) => { setDone(r); setP(null); } });
  const why: Record<string, string> = {
    name: t('নাম নেই', 'Name is missing'), guardianPhone: t('ফোন নম্বর ঠিক নেই', 'Phone number is wrong'), batchUnknown: t('এই নামে ব্যাচ নেই', 'No batch with this name'), batch: t('ব্যাচ লিখুন', 'Batch is missing'), joinDate: t('তারিখ ঠিক নেই', 'Date is wrong'),
    discountReason: t('ছাড়ের কারণ লিখুন', 'Discount needs a reason'), discount: t('ছাড়ের অঙ্ক ঠিক নেই', 'Discount is not an amount'), openingDue: t('বকেয়ার অঙ্ক ঠিক নেই', 'Old due is not an amount'), discountOwnerOnly: t('ছাড় শুধু মালিক দিতে পারেন', 'Only the owner can give a discount'),
  };
  return (
    <Page title={t('এক্সেল থেকে শিক্ষার্থী', 'Students from Excel')} back="/app/students">
      {done && <Card role="status" className="space-y-3"><p className="text-lg font-semibold text-paid">{t(`${n(done.created)} জন যোগ হয়েছে`, `${done.created} students added`)}</p>{done.skipped > 0 && <p>{t(`${n(done.skipped)} জন আগেই ছিল`, `${done.skipped} were already there`)}</p>}<Button asChild><Link href="/app/students">{t('তালিকা দেখুন', 'See the list')}</Link></Button></Card>}
      <Card className="space-y-3">
        <p>{t('নমুনা ফাইলটি নামিয়ে পূরণ করুন, তারপর আপলোড করুন। ব্যাচের নাম অ্যাপের সাথে মিলতে হবে।', 'Download the template, fill it in, then upload it. Batch names must match the ones in the app.')}</p>
        <div className="flex flex-wrap gap-2"><Busy variant="outline" busy={tpl.isPending} onClick={() => tpl.mutate()}><Download />{t('নমুনা ফাইল', 'Template')}</Busy>
          <Button asChild><label className="focus-within:ring-[3px] focus-within:ring-ring/50"><Upload />{read.isPending ? t('পড়া হচ্ছে…', 'Reading…') : t('ফাইল আপলোড', 'Upload file')}<input type="file" accept=".xlsx" className="sr-only" disabled={read.isPending} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) read.mutate(f); }} /></label></Button></div>
      </Card>
      {p && <>
        <p className="font-medium">{t(`${n(p.summary.new)} জন নতুন`, `${p.summary.new} new`)}{p.summary.enrol > 0 && t(`, ${n(p.summary.enrol)} জন আরেক ব্যাচে`, `, ${p.summary.enrol} joining another batch`)}{p.summary.duplicate > 0 && t(`, ${n(p.summary.duplicate)}টি আগেই আছে`, `, ${p.summary.duplicate} already there`)}{p.summary.error > 0 && <span className="text-due">{t(`, ${n(p.summary.error)}টিতে ভুল`, `, ${p.summary.error} with mistakes`)}</span>}</p>
        <Busy size="lg" className="w-full" busy={save.isPending} disabled={!good.length} onClick={() => save.mutate()}>{p.summary.error ? t(`ভুলগুলো বাদ দিয়ে ${n(good.length)}টি যোগ করুন`, `Add ${good.length}, skip the mistakes`) : t(`${n(good.length)}টি যোগ করুন`, `Add ${good.length}`)}</Busy>
        <ul className="khata">{[...p.rows].sort((a, b) => Number(b.state === 'error') - Number(a.state === 'error')).map((r) => <li key={r.row} className="flex min-h-14 items-center gap-3 pr-3"><span className="tnum w-11 shrink-0 text-center text-sm text-muted-foreground">{n(r.row)}</span><span className="min-w-0 flex-1 py-2"><span className="block truncate font-medium">{r.data.name || '-'}</span><span className="block text-sm text-muted-foreground">{localPhone(r.data.guardianPhone) || '-'} {r.data.batch && `· ${r.data.batch}`}</span>{r.errors.length > 0 && <span className="block text-sm text-due">{r.errors.map((e) => why[e] ?? e).join(', ')}</span>}</span><span className="text-sm">{{ new: t('নতুন', 'New'), enrol: t('নতুন ব্যাচ', 'New batch'), duplicate: t('আছে', 'Exists'), error: t('ভুল', 'Mistake') }[r.state]}</span></li>)}</ul>
      </>}
    </Page>
  );
}
