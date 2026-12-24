'use client';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { dhakaMonth } from '@batchkhata/shared/client';
import { Empty, Load, MonthSelect, Page, Select, studentName } from '@/components/app/bits';
import { useApi, useBatches } from '@/lib/data';
import { useI18n } from '@/lib/i18n';

export default function Report() {
  const i = useI18n();
  const { t, n } = i;
  const batches = useBatches();
  const [picked, setBatch] = useState(useSearchParams().get('batch') ?? '');
  const [month, setMonth] = useState(dhakaMonth(new Date()));
  const batch = picked || batches.data?.[0]?.id;
  const q = useApi<{ classes: string[]; students: { id: string; no: number; name: string | null; present: number; absent: number }[] }>(batch ? `/attendance/report?batchId=${batch}&month=${month}` : null);
  return (
    <Page wide title={t('হাজিরার হিসাব', 'Attendance report')} back="/app/attendance">
      <div className="grid grid-cols-2 gap-2"><Select aria-label={t('ব্যাচ', 'Batch')} value={batch ?? ''} onChange={(e) => setBatch(e.target.value)}>{batches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select><MonthSelect value={month} onChange={setMonth} /></div>
      {batches.data && !batches.data.length ? <Empty>{t('কোনো ব্যাচ নেই।', 'No batches.')}</Empty> : <Load q={q}>{(d) => !d.classes.length ? <Empty>{t('এই মাসে হাজিরা নেওয়া হয়নি।', 'No attendance this month.')}</Empty> : (
        <><p>{t(`${n(d.classes.length)}টি ক্লাস`, `${d.classes.length} classes`)}</p><table className="khata w-full border-collapse"><thead><tr className="border-b text-left text-sm text-muted-foreground"><th className="w-11 py-2" /><th className="py-2 pl-3 font-medium">{t('নাম', 'Name')}</th><th className="px-2 text-right font-medium">{t('উপস্থিত', 'Present')}</th><th className="px-3 text-right font-medium">{t('অনুপস্থিত', 'Absent')}</th></tr></thead>
          <tbody>{d.students.map((s) => <tr key={s.id} className="tnum h-12 border-b last:border-0"><td className="text-center text-sm text-muted-foreground">{n(s.no)}</td><td className="pl-3 font-medium">{studentName(s, i)}</td><td className="px-2 text-right">{n(s.present)}</td><td className={`px-3 text-right font-semibold ${s.absent ? 'text-due' : ''}`}>{n(s.absent)}</td></tr>)}</tbody></table></>
      )}</Load>}
    </Page>
  );
}
