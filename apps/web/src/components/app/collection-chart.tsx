'use client';
import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Card } from './bits';

/** Fees collected in each of the last six months. Point at a bar, tap it or tab to it to read its amount. */
export function CollectionChart({ data }: { data: { month: string; collectedPaisa: number }[] }) {
  const { t, taka, month } = useI18n();
  const [on, setOn] = useState(data.length - 1);
  const max = Math.max(...data.map((d) => d.collectedPaisa), 1);
  const cur = data[on]!;
  return (
    <Card className="space-y-3" data-testid="collection-chart">
      <div><h2 className="text-lg font-semibold">{t('মাসে মাসে জমা', 'Collected each month')}</h2><p className="tnum text-sm text-muted-foreground" aria-live="polite">{month(cur.month)}: <b className="text-lg text-foreground">{taka(cur.collectedPaisa)}</b></p></div>
      <div className="grid grid-cols-6 border-b" onMouseLeave={() => setOn(data.length - 1)}>
        {data.map((d, k) => (
          <button key={d.month} type="button" aria-label={`${month(d.month)}: ${taka(d.collectedPaisa)}`} onMouseEnter={() => setOn(k)} onFocus={() => setOn(k)} onClick={() => setOn(k)} className="flex h-44 items-end justify-center px-1">
            <span className={cn('w-full max-w-10 rounded-t-[6px] bg-primary transition-opacity', on !== k && 'opacity-45')} style={{ height: d.collectedPaisa > 0 ? `max(3px, ${(d.collectedPaisa / max) * 100}%)` : 0 }} />
          </button>
        ))}
      </div>
      <div aria-hidden className="-mt-2 grid grid-cols-6 text-center text-xs text-muted-foreground">{data.map((d) => <span key={d.month} className="truncate">{month(d.month).split(' ')[0]}</span>)}</div>
    </Card>
  );
}
