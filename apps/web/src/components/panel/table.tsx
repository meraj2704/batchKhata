'use client';
import Link from 'next/link';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export interface Col<R> { label: string; value: (r: R) => string | number | null; cell?: (r: R) => ReactNode; num?: boolean }
const SIZE = 25;
/** A sortable table with pages. On a phone each row becomes a small card, or whatever `phone` draws. The first column names the row. */
export function DataTable<R extends { id: string }>({ rows, cols, href, empty, foot, phone }: { rows: R[]; cols: Col<R>[]; href?: (r: R) => string; empty?: string; foot?: ReactNode[]; phone?: (r: R) => ReactNode }) {
  const { t, n } = useI18n();
  const [sort, setSort] = useState<{ i: number; down: boolean } | null>(null);
  const [page, setPage] = useState(0);
  const [all, setAll] = useState(false);
  // Paper has no "Next" button, so every row is printed.
  useEffect(() => {
    const on = () => flushSync(() => setAll(true)), off = () => setAll(false);
    window.addEventListener('beforeprint', on); window.addEventListener('afterprint', off);
    return () => { window.removeEventListener('beforeprint', on); window.removeEventListener('afterprint', off); };
  }, []);
  if (!rows.length) return <p className="p-8 text-center text-muted-foreground">{empty ?? t('দেখানোর কিছু নেই।', 'Nothing to show.')}</p>;
  const val = sort && cols[sort.i]!.value;
  const sorted = val ? [...rows].sort((a, b) => {
    const x = val(a), y = val(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1; // blanks always last
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * (sort!.down ? -1 : 1);
  }) : rows;
  const pages = Math.ceil(rows.length / SIZE), at = Math.min(page, pages - 1), shown = all ? sorted : sorted.slice(at * SIZE, at * SIZE + SIZE);
  const show = (c: Col<R>, r: R) => (c.cell ? c.cell(r) : (c.value(r) ?? '-'));
  const name = (r: R, cls: string) => (href ? <Link href={href(r)} className={cn('font-medium text-primary hover:underline', cls)}>{show(cols[0]!, r)}</Link> : <span className="font-medium">{show(cols[0]!, r)}</span>);
  return (
    <>
      <div className="hidden overflow-x-auto md:block print:block"><table className="tnum w-full text-sm">
        <thead className="border-b bg-muted/50 text-left"><tr>{cols.map((c, i) => <th key={c.label} aria-sort={sort?.i === i ? (sort.down ? 'descending' : 'ascending') : undefined} className={cn('px-3 first:pl-4 last:pr-4', c.num && 'text-right')}><button type="button" onClick={() => { setSort(sort?.i === i ? { i, down: !sort.down } : { i, down: !!c.num }); setPage(0); }} className="inline-flex min-h-10 items-center gap-1 font-medium whitespace-nowrap text-muted-foreground hover:text-foreground">{c.label}{sort?.i === i && (sort.down ? <ArrowDown className="size-3.5" /> : <ArrowUp className="size-3.5" />)}</button></th>)}</tr></thead>
        <tbody>{shown.map((r) => <tr key={r.id} className="border-t hover:bg-muted/40">{cols.map((c, i) => <td key={c.label} className={cn('px-3 py-2.5 first:pl-4 last:pr-4', c.num && 'text-right whitespace-nowrap')}>{i === 0 ? name(r, '') : show(c, r)}</td>)}</tr>)}</tbody>
        {foot && <tfoot className="print:table-row-group"><tr className="border-t-2 font-bold">{foot.map((f, i) => <td key={i} className={cn('px-3 py-2.5 first:pl-4 last:pr-4', cols[i]!.num && 'text-right')}>{f}</td>)}</tr></tfoot>}
      </table></div>
      <ul className="tnum divide-y md:hidden print:hidden">{shown.map((r) => phone ? <li key={r.id}>{phone(r)}</li> : <li key={r.id} className="relative space-y-1.5 p-4">{name(r, 'text-base after:absolute after:inset-0')}<dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">{cols.slice(1).map((c) => <div key={c.label} className="min-w-0"><dt className="text-xs text-muted-foreground">{c.label}</dt><dd className="break-words">{show(c, r)}</dd></div>)}</dl></li>)}
        {foot && <li className="p-4"><dl className="grid grid-cols-2 gap-x-4 text-sm font-bold">{foot.map((f, i) => f != null && f !== '' && i > 0 && <div key={i}><dt className="text-xs font-normal text-muted-foreground">{t('মোট', 'Total')}: {cols[i]!.label}</dt><dd>{f}</dd></div>)}</dl></li>}</ul>
      {pages > 1 && <div className="no-print tnum flex items-center justify-between gap-3 border-t px-4 py-2 text-sm text-muted-foreground"><span>{t(`${n(rows.length)}টির মধ্যে ${n(at * SIZE + 1)}–${n(Math.min(rows.length, at * SIZE + SIZE))}`, `${at * SIZE + 1} to ${Math.min(rows.length, at * SIZE + SIZE)} of ${rows.length}`)}</span><span className="flex gap-2"><Button variant="outline" size="sm" disabled={at === 0} onClick={() => setPage(at - 1)}>{t('আগের', 'Previous')}</Button><Button variant="outline" size="sm" disabled={at === pages - 1} onClick={() => setPage(at + 1)}>{t('পরের', 'Next')}</Button></span></div>}
    </>
  );
}
