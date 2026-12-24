'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Panel } from './panel';

/** Checked for colour-blind readers and for contrast with white. Always used in this order. */
const COLOR = ['#2b4fd0', '#f47230'];

/** Round steps for the axis: 1, 2, 2.5 or 5 times a power of ten. */
export function ticks(max: number) {
  if (max <= 0) return [0, 1];
  const rough = max / 4, p = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= rough && Number.isInteger(x)) ?? 1);
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}
const short = (v: number, big: boolean, lang: string) => (big && v >= 1000 && lang === 'en' ? `${v / 1000}K` : v.toLocaleString('en-IN'));

export interface Point { key: string; label: string; full: string; values: number[] }
/** Columns over time. Two series are stacked when they add up to a whole, or stand `beside` each other when they do not. Point at a column, tap it or tab to it to read it; the table shows everything. */
export function Columns({ title, sub, data, series, format, className, beside }: { title: string; sub?: string; data: Point[]; series: string[]; format: (v: number) => string; className?: string; beside?: boolean }) {
  const { t, n, lang } = useI18n();
  const [on, setOn] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const total = (p: Point) => (beside ? Math.max(0, ...p.values) : p.values.reduce((a, b) => a + Math.max(0, b), 0));
  const ys = ticks(Math.max(...data.map(total))), top = ys.at(-1)!, every = data.length > 12 ? 3 : 1;
  const cur = on === null ? null : data[on]!;
  return (
    <Panel title={title} sub={sub} className={className} action={<button type="button" aria-pressed={table} onClick={() => setTable(!table)} className="no-print min-h-9 rounded-md px-2 text-sm font-medium text-primary hover:bg-muted">{table ? t('চার্ট', 'Chart') : t('ছক', 'Table')}</button>}>
      {series.length > 1 && !table && <ul className="mb-3 flex flex-wrap gap-4 text-sm">{series.map((s, i) => <li key={s} className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-xs" style={{ background: COLOR[i] }} />{s}</li>)}</ul>}
      {table ? (
        <div className="max-h-72 overflow-auto"><table className="tnum w-full text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="py-2 font-medium">{t('মাস', 'Month')}</th>{series.map((s) => <th key={s} className="py-2 text-right font-medium">{s}</th>)}</tr></thead><tbody>{data.map((p) => <tr key={p.key} className="border-b last:border-0"><td className="py-2">{p.full}</td>{p.values.map((v, i) => <td key={i} className="py-2 text-right">{format(v)}</td>)}</tr>)}</tbody></table></div>
      ) : (
        <div className="grid grid-cols-[auto_1fr] gap-x-2" onMouseLeave={() => setOn(null)}>
          <div aria-hidden className="tnum relative h-48 text-right text-xs text-muted-foreground"><span className="invisible">{n(short(top, top >= 10_000, lang))}</span>{ys.map((y) => <span key={y} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(y / top) * 100}%` }}>{n(short(y, top >= 10_000, lang))}</span>)}</div>
          <div className="relative h-48">
            {ys.map((y) => <span key={y} aria-hidden className={cn('absolute inset-x-0 border-t', y === 0 && 'border-input')} style={{ bottom: `${(y / top) * 100}%` }} />)}
            <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}>
              {data.map((p, k) => (
                <button key={p.key} type="button" aria-label={`${p.full}: ${p.values.map((v, i) => `${series[i]} ${format(v)}`).join(', ')}`} onMouseEnter={() => setOn(k)} onFocus={() => setOn(k)} onBlur={() => setOn(null)} onClick={() => setOn(k)} className={cn('flex h-full rounded-sm px-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring', beside ? 'items-end justify-center gap-0.5' : 'flex-col-reverse items-center', on === k && 'bg-muted/70')}>
                  {p.values.map((v, i) => v > 0 && <span key={i} className={cn('w-full max-w-6', (beside || i === p.values.findLastIndex((x) => x > 0)) && 'rounded-t-[5px]', !beside && i > 0 && 'border-b-2 border-card')} style={{ height: `max(3px, ${(v / top) * 100}%)`, background: COLOR[i] }} />)}
                </button>
              ))}
            </div>
            {cur && <div role="status" className="pointer-events-none absolute top-0 z-10 w-max max-w-52 rounded-lg border bg-popover px-3 py-2 text-sm shadow-lift" style={on! < data.length / 2 ? { left: `${((on! + 1) / data.length) * 100}%` } : { right: `${((data.length - on!) / data.length) * 100}%` }}><p className="text-muted-foreground">{cur.full}</p>{cur.values.map((v, i) => <p key={i} className="tnum flex items-center gap-2"><span aria-hidden className="h-0.5 w-3" style={{ background: COLOR[i] }} /><b>{format(v)}</b><span className="text-muted-foreground">{series[i]}</span></p>)}</div>}
          </div>
          <span />
          <div aria-hidden className="mt-1.5 grid text-center text-xs text-muted-foreground" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}>{data.map((p, k) => <span key={p.key} className="overflow-visible whitespace-nowrap">{(data.length - 1 - k) % every === 0 ? p.label : ''}</span>)}</div>
        </div>
      )}
    </Panel>
  );
}

/** Amounts by name. Every bar carries its number, so it needs no tooltip. */
export function BarList({ rows, format }: { rows: { label: string; value: number; href?: string }[]; format?: (v: number) => string }) {
  const { t, n } = useI18n();
  const max = Math.max(...rows.map((r) => r.value), 1), show = format ?? ((v: number) => n(v.toLocaleString('en-IN')));
  if (!rows.length) return <p className="py-6 text-center text-muted-foreground">{t('এখনও কিছু নেই।', 'Nothing yet.')}</p>;
  return <ul className="space-y-3">{rows.map((r) => <li key={r.href ?? r.label}><div className="mb-1 flex justify-between gap-3 text-sm">{r.href ? <Link href={r.href} className="truncate hover:underline">{r.label}</Link> : <span className="truncate">{r.label}</span>}<b className="tnum">{show(r.value)}</b></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-r-[4px]" style={{ width: r.value > 0 ? `max(3px, ${(r.value / max) * 100}%)` : 0, background: COLOR[0] }} /></div></li>)}</ul>;
}
