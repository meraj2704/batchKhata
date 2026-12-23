'use client';
import { FileSpreadsheet, Plus } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useDeferredValue, useState } from 'react';
import { Avatar, Empty, Load, Page, Select, studentName } from '@/components/app/bits';
import { useCentre } from '@/components/app/shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useApi, useBatches } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { StudentRow } from '@/lib/types';

/** The header search opens this page with ?q=, also while it is already open. */
export default function Students() { const q = useSearchParams().get('q') ?? ''; return <List key={q} find={q} />; }
function List({ find }: { find: string }) {
  const i = useI18n();
  const { t, n, taka } = i;
  const { teacher, canWrite } = useCentre();
  const [f, set] = useState({ q: find, batchId: '', status: 'ACTIVE' });
  const late = useDeferredValue(f);
  const batches = useBatches();
  const q = useApi<StudentRow[]>(`/students?${new URLSearchParams(Object.entries(late).filter(([, v]) => v))}`);
  const add = !teacher && canWrite;
  return (
    <Page wide title={t('শিক্ষার্থী', 'Students')} action={add && <><Button asChild variant="outline"><Link href="/app/students/import"><FileSpreadsheet />{t('এক্সেল', 'Excel')}</Link></Button><Button asChild><Link href="/app/students/new"><Plus />{t('যোগ', 'Add')}</Link></Button></>}>
      <div className="grid gap-2 lg:grid-cols-2">
      <Input type="search" aria-label={t('খুঁজুন', 'Search')} placeholder={teacher ? t('নাম বা নম্বর', 'Name or number') : t('নাম, নম্বর বা ফোন', 'Name, number or phone')} value={f.q} onChange={(e) => set({ ...f, q: e.target.value })} />
      <div className="grid grid-cols-2 gap-2"><Select aria-label={t('ব্যাচ', 'Batch')} value={f.batchId} onChange={(e) => set({ ...f, batchId: e.target.value })}><option value="">{t('সব ব্যাচ', 'All batches')}</option>{batches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>{!teacher && <Select aria-label={t('অবস্থা', 'Status')} value={f.status} onChange={(e) => set({ ...f, status: e.target.value })}><option value="ACTIVE">{t('চলমান', 'Active')}</option><option value="LEFT">{t('চলে গেছে', 'Left')}</option></Select>}</div>
      </div>
      <Load q={q} empty={<Empty action={add && !f.q && !f.batchId && <Button asChild><Link href="/app/students/new">{t('প্রথম শিক্ষার্থী যোগ করুন', 'Add the first student')}</Link></Button>}>{f.q ? t('এই নামে কেউ নেই।', 'Nobody matches this search.') : t('এখানে কোনো শিক্ষার্থী নেই।', 'No students here.')}</Empty>}>{(rows) => (
        <><p className="text-sm text-muted-foreground">{t(`${n(rows.length)} জন`, `${rows.length} students`)}</p>
          <ul className="khata">{rows.map((s) => <li key={s.id}><Link href={`/app/students/${s.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-muted/60"><Avatar name={studentName(s, i)} /><span className="min-w-0 flex-1 lg:flex lg:items-center lg:gap-4"><span className="block truncate font-medium lg:w-2/5">{studentName(s, i)}</span><span className="block truncate text-sm text-muted-foreground lg:flex-1">#{n(s.no)} · {s.batches.map((b) => b.name).join(', ') || t('ব্যাচ নেই', 'No batch')}</span></span><span className="tnum shrink-0 text-right font-semibold text-due lg:w-28">{!!s.duePaisa && taka(s.duePaisa)}</span></Link></li>)}</ul></>
      )}</Load>
    </Page>
  );
}
