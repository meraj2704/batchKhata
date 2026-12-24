'use client';
import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { PanelLink } from '../panel/panel';
import { Card } from './bits';

/** Fees collected in each of the last six months. Point at a bar, tap it or tab to it to read its amount. */
export function CollectionChart({ data, more }: { data: { month: string; collectedPaisa: number }[]; more?: boolean }) {
  const { t, taka, month, monthShort } = useI18n();
  const [on, setOn] = useState(data.length - 1);
  const max = Math.max(...data.map((d) => d.collectedPaisa), 1);
  const cur = data[on]!;
  return (
    <Card className="space-y-3 lg:p-5" data-testid="collection-chart">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{t('মাসে মাসে জমা', 'Collected each month')}</h2><p className="tnum text-sm text-muted-foreground" aria-live="polite">{month(cur.month)}: <b className="text-lg text-foreground">{taka(cur.collectedPaisa)}</b></p></div>{more && <PanelLink href="/app/analytics">{t('বিশ্লেষণ', 'Analytics')}</PanelLink>}</div>
      <div className="grid grid-cols-6 border-b" onMouseLeave={() => setOn(data.length - 1)}>
        {data.map((d, k) => (
          <button key={d.month} type="button" aria-label={`${month(d.month)}: ${taka(d.collectedPaisa)}`} onMouseEnter={() => setOn(k)} onFocus={() => setOn(k)} onClick={() => setOn(k)} className="flex h-48 items-end justify-center px-1">
            <span className={cn('w-full max-w-14 rounded-t-[6px] bg-linear-to-t from-[#2b3fd0] to-[#2f7fe6] transition-opacity', on !== k && 'opacity-45')} style={{ height: d.collectedPaisa > 0 ? `max(3px, ${(d.collectedPaisa / max) * 100}%)` : 0 }} />
          </button>
        ))}
      </div>
      <div aria-hidden className="-mt-2 grid grid-cols-6 text-center text-xs text-muted-foreground">{data.map((d) => <span key={d.month} className="truncate">{monthShort(d.month)}</span>)}</div>
    </Card>
  );
}
