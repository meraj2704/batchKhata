'use client';
import { addDays, addMonths, dhakaDate, monthEnd } from '@batchkhata/shared/client';
import { Select } from '@/components/app/bits';
import { Input } from '@/components/ui/input';

export interface Range { preset: string; from: string; to: string }
const make = (preset: string): Range => {
  const today = dhakaDate(new Date()), m = today.slice(0, 7), last = addMonths(m, -1);
  const [from, to] = ({ month: [`${m}-01`, today], last: [`${last}-01`, monthEnd(last)], q: [`${addMonths(m, -2)}-01`, today], half: [`${addMonths(m, -5)}-01`, today], year: [`${m.slice(0, 4)}-01-01`, today], next30: [today, addDays(today, 30)], next90: [today, addDays(today, 90)], past30: [addDays(today, -30), today] } as Record<string, [string, string]>)[preset]!;
  return { preset, from, to };
};
const PAST = { month: 'This month', last: 'Last month', q: 'Last 3 months', half: 'Last 6 months', year: 'This year' }, AHEAD = { next30: 'Next 30 days', next90: 'Next 90 days', past30: 'Ended in last 30 days' };
export const pastRange = () => make('half');
export const aheadRange = () => make('next30');
export const rangeQuery = (r: Range) => `from=${r.from}&to=${r.to}`;
export const rangeOk = (r: Range) => !!r.from && !!r.to && r.from <= r.to;
export function RangePick({ value, onChange, ahead }: { value: Range; onChange: (r: Range) => void; ahead?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
      <Select aria-label="Period" className="col-span-2 sm:w-48" value={value.preset} onChange={(e) => onChange(e.target.value === 'custom' ? { ...value, preset: 'custom' } : make(e.target.value))}>{Object.entries(ahead ? AHEAD : PAST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}<option value="custom">Other dates</option></Select>
      {value.preset === 'custom' && <><Input type="date" aria-label="From" value={value.from} max={value.to} onChange={(e) => onChange({ ...value, from: e.target.value })} /><Input type="date" aria-label="To" value={value.to} min={value.from} onChange={(e) => onChange({ ...value, to: e.target.value })} /></>}
    </div>
  );
}
